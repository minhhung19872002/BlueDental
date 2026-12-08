import { expect, request as playwrightRequest, test, type APIRequestContext, type Page } from "@playwright/test";
import { BRANCH2_USER, login } from "./fixtures/auth";
import { sqlScalar } from "./fixtures/chatApi";
import {
  call,
  collectOnFirstLine,
  openNewSlip,
  PAYMENTS_API,
  revisionOf,
  settleReceipt,
  writeOnFirstLine,
  type Receipt,
} from "./fixtures/ledgerReceipt";

/**
 * F-71 Yêu cầu xuất HĐ (BA 2026-10-12, flow P1811): a receipt marked "Xuất hóa
 * đơn đỏ" prints its PHIẾU THU with a QR; the QR opens a public form; what the
 * customer sends lands as a Mới request. Xử lý hands it to EasyInvoice (Chờ xử
 * lý), whose sync brings it back Đã xuất HĐ or Đã hủy; Đã hủy is sent again
 * (Xử lý lại) or closed for good (Hủy yêu cầu → Đã hủy yêu cầu).
 *
 * Real stack only: real login, a fresh slip and receipts through the real
 * dialogs, every call a real HTTP request into PostgreSQL, the public page
 * called from a context with no session at all. Nothing here sends an invoice
 * to EasyInvoice: Xử lý is only called where the server must refuse it before
 * sending (a 9-digit CCCD, a state that is not Mới / Đã hủy), and the states
 * only EasyInvoice can produce are written straight into the database.
 */

const REQUESTS = "/api/v1/app/invoice-requests";
const PUBLIC = "/api/v1/public/invoice-requests";
const RECEIPT_PDF = "/api/v1/app/e-invoices/receipt-pdf";

const STATUS = { Pending: 1, Processing: 2, Issued: 4, Cancelled: 5, Withdrawn: 6 } as const;

interface InvoiceRequest {
  id: string;
  code: string;
  status: number;
  source: number;
  patientPaymentId: string | null;
  paymentCode: string;
  serviceName: string;
  amount: number;
  fullName: string;
  birthYear: number | null;
  phone: string;
  nationalId: string | null;
  email: string;
  companyName: string | null;
  taxCode: string | null;
  isCompany: boolean;
  assigneeName: string | null;
  invoiceNo: string | null;
  reason: string | null;
  requestedAt: string;
  dueAt: string;
}

const errorCode = (body: Record<string, unknown>) => (body.error as { code?: string } | undefined)?.code;
const tokenOf = (url: string) => url.substring(url.lastIndexOf("/") + 1);

/** A request with no cookie, no header — what a phone that scanned the QR sends. */
async function anonymous(baseURL: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL, extraHTTPHeaders: { accept: "application/json" } });
}

async function json(res: Awaited<ReturnType<APIRequestContext["get"]>>) {
  return { status: res.status(), body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

/**
 * What only EasyInvoice's sync can do — Chờ xử lý, Đã xuất HĐ, Đã hủy — written
 * into PostgreSQL, so no invoice is ever sent from a test. The id is the API's.
 */
function forceStatus(id: string, status: number, extra = ""): void {
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  sqlScalar(`update bd_invoice_requests set "Status"=${status}${extra} where "Id"='${id}'`);
}

const issue = (id: string, invoiceNo: string) =>
  forceStatus(id, STATUS.Issued, `,"InvoiceNo"='${invoiceNo}',"CompletedAt"=now()`);

/** Every action that needs Mới or Đã hủy is refused with 0009, and nothing moved. */
async function expectViewOnly(page: Page, id: string, status: number) {
  for (const action of ["process", "withdraw"]) {
    const res = await call(page, `${REQUESTS}/${id}/${action}`, { method: "POST", json: { reason: "e2e" } });
    expect(res.status, `${action} on status ${status}`).toBe(403);
    expect(errorCode(res.body)).toBe("BlueDental:InvoiceRequest:0009");
  }
  expect((await call(page, `${REQUESTS}/${id}`)).body.status).toBe(status);
}

async function withdrawAll(page: Page, ids: string[]) {
  for (const id of ids) {
    await call(page, `${REQUESTS}/${id}/withdraw`, { method: "POST", json: { reason: "e2e cleanup" } });
  }
}

test.describe("F-71 Yêu cầu xuất HĐ — real API", () => {
  test.setTimeout(180_000);

  test("QR form → request → P1811 flow, with masking, edit while Mới and branch scope", async ({ page, browser, baseURL }) => {
    await login(page);
    await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const viaQr = await collectOnFirstLine(page, { redInvoice: true });
    const byStaff = await collectOnFirstLine(page);
    const created: string[] = [];
    let patientName: string | undefined;

    try {
      // ── ① A red-invoice receipt prints its PHIẾU THU (QR inside) and owns one link ──
      const pdf = await page.request.post(RECEIPT_PDF, {
        data: { patientPaymentId: viaQr.id, lines: [] },
        headers: {
          accept: "application/pdf, application/json",
          RequestVerificationToken: decodeURIComponent(
            (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")?.value ?? "",
          ),
        },
      });
      expect(pdf.status(), await pdf.text()).toBe(200);
      expect(pdf.headers()["content-type"]).toContain("application/pdf");

      const link = await call(page, `${REQUESTS}/links/${viaQr.id}`, { method: "POST" });
      expect(link.status, JSON.stringify(link.body)).toBe(200);
      const url = String(link.body.url);
      expect(url).toMatch(/\/invoice-request\/[A-Za-z0-9_-]{43}$/);
      const again = await call(page, `${REQUESTS}/links/${viaQr.id}`, { method: "POST" });
      expect(tokenOf(String(again.body.url)), "one receipt keeps one QR").toBe(tokenOf(url));

      // ── ② The public form: no session, contact details only as hints ─────────
      const phone = await anonymous(baseURL ?? "http://127.0.0.1:8080");
      try {
        expect((await phone.get(`${REQUESTS}?patientId=${viaQr.patientId}`)).status(), "staff list needs a login").toBe(401);
        expect((await phone.get(`${PUBLIC}/short`)).status()).toBe(404);
        expect((await phone.get(`${PUBLIC}/${"x".repeat(43)}`)).status()).toBe(404);

        const form = await json(await phone.get(`${PUBLIC}/${tokenOf(url)}`));
        expect(form.status, JSON.stringify(form.body)).toBe(200);
        expect(form.body.paymentCode).toBe(viaQr.code);
        expect(form.body.amount).toBe(viaQr.amount);
        expect(String(form.body.fullName).length).toBeGreaterThan(0);
        patientName = String(form.body.fullName);
        expect(form.body.submitted).toBe(false);
        expect(form.body.expired).toBe(false);
        for (const hint of ["phoneHint", "nationalIdHint"] as const) {
          const value = form.body[hint];
          if (value) expect(String(value), `${hint} must be masked`).toContain("*");
        }

        const company = { isCompany: true, companyName: "Công ty TNHH E2E", taxCode: "0101234567" };
        const noTaxCode = await json(await phone.post(`${PUBLIC}/${tokenOf(url)}`, {
          data: { isCompany: true, companyName: "Công ty E2E", companyAddress: "1 Đường Thử" },
        }));
        expect(noTaxCode.status, "a company needs its MST").toBe(403);
        expect(errorCode(noTaxCode.body)).toBe("BlueDental:InvoiceRequest:0004");
        // EasyInvoice refuses a Mã số thuế with no address, so the form does too.
        const noAddress = await json(await phone.post(`${PUBLIC}/${tokenOf(url)}`, { data: company }));
        expect(noAddress.status, JSON.stringify(noAddress.body)).toBe(403);
        expect(errorCode(noAddress.body)).toBe("BlueDental:InvoiceRequest:0018");

        const sent = await json(await phone.post(`${PUBLIC}/${tokenOf(url)}`, {
          data: {
            ...company,
            // Công ty asks no personal lines: whatever comes is dropped (R-916).
            fullName: "Khách QR E2E",
            phone: "0900000916",
            nationalId: "012345678916",
            companyAddress: "1 Đường Thử, Hà Nội",
            email: "e2e.qr@example.com",
            wantsPaperInvoice: true,
          },
        }));
        expect(sent.status, JSON.stringify(sent.body)).toBe(200);
        expect(String(sent.body.code)).toMatch(/^YC-HD-\d{4}$/);

        // Scanned again while Mới (R-1380): the form opens on the request, company lines whole.
        const reopened = (await json(await phone.get(`${PUBLIC}/${tokenOf(url)}`))).body;
        expect([reopened.submitted, reopened.processed, reopened.expired]).toEqual([false, false, false]);
        expect([reopened.requestCode, reopened.isCompany, reopened.companyName, reopened.taxCode, reopened.wantsPaperInvoice])
          .toEqual([sent.body.code, true, "Công ty TNHH E2E", "0101234567", true]);
        expect(reopened.companyAddress).toBe("1 Đường Thử, Hà Nội");
        expect(String(reopened.emailHint), "the email stays a hint").toBe("e***@example.com");

        // Sent again, it goes over the same request; the Email left blank keeps the one given.
        const twice = await json(await phone.post(`${PUBLIC}/${tokenOf(url)}`, {
          data: { ...company, companyAddress: "1 Đường Thử, Hà Nội", wantsPaperInvoice: true },
        }));
        expect(twice.status, JSON.stringify(twice.body)).toBe(200);
        expect([twice.body.code, twice.body.updated], "one request per receipt, edited in place").toEqual([sent.body.code, true]);
      } finally {
        await phone.dispose();
      }

      // ── ③ It lands on the patient's list as Mới, read back by a separate GET ──
      const listed = await call(page, `${REQUESTS}?patientId=${viaQr.patientId}&maxResultCount=50`);
      expect(listed.status).toBe(200);
      const qrRequest = (listed.body.items as InvoiceRequest[]).find((r) => r.patientPaymentId === viaQr.id);
      expect(qrRequest, "the customer's answer is on the Hóa đơn tab").toBeDefined();
      const request = qrRequest as InvoiceRequest;
      created.push(request.id);
      expect(request.status).toBe(STATUS.Pending);
      expect(request.source).toBe(1);
      expect(request.isCompany).toBe(true);
      expect(request.taxCode).toBe("0101234567");
      expect(request.fullName, "Công ty keeps the patient's name, not the one typed").toBe(patientName);
      expect([request.phone, request.nationalId, request.birthYear], "Công ty stores no personal lines").toEqual(["", null, null]);
      expect(request.email).toBe("e2e.qr@example.com");
      expect(request.paymentCode).toBe(viaQr.code);
      expect(request.assigneeName, "nobody pressed Xử lý yet").toBeNull();
      expect(new Date(request.dueAt).getTime() - new Date(request.requestedAt).getTime()).toBe(24 * 3600 * 1000);

      const duplicate = await call(page, REQUESTS, {
        method: "POST",
        json: { patientPaymentId: viaQr.id, fullName: "Trùng" },
      });
      expect(duplicate.status, "one live request per receipt").toBe(403);
      expect(errorCode(duplicate.body)).toBe("BlueDental:InvoiceRequest:0008");

      // ── ④ Mới can be corrected; once EasyInvoice issued it, it is only looked at ──
      const edited = await call(page, `${REQUESTS}/${request.id}`, {
        method: "PUT",
        json: { isCompany: true, companyName: "Công ty TNHH E2E", taxCode: "0101234567", companyAddress: "2 Đường Đã Sửa, Hà Nội" },
      });
      expect(edited.status, JSON.stringify(edited.body)).toBe(200);
      expect(edited.body.companyAddress).toBe("2 Đường Đã Sửa, Hà Nội");
      expect(edited.body.email, "Email is optional for a company too").toBeFalsy();
      expect(edited.body.fullName, "an edit keeps the name on the request").toBe(patientName);
      expect(edited.body.status).toBe(STATUS.Pending);

      issue(request.id, "0001234");
      const issued = await call(page, `${REQUESTS}/${request.id}`);
      expect([issued.body.status, issued.body.invoiceNo]).toEqual([STATUS.Issued, "0001234"]);
      await expectViewOnly(page, request.id, STATUS.Issued);
      const lateEdit = await call(page, `${REQUESTS}/${request.id}`, { method: "PUT", json: { isCompany: true, ...edited.body } });
      expect(lateEdit.status, "an issued request is final").toBe(403);
      expect(errorCode(lateEdit.body)).toBe("BlueDental:InvoiceRequest:0009");

      // ── ⑤ Staff key one in: Cá nhân needs the CCCD and an address, not the SĐT ──
      const options = await call(page, `${REQUESTS}/payment-options/${byStaff.patientId}`);
      const offered = (options.body as unknown as { patientPaymentId: string }[]).map((o) => o.patientPaymentId);
      expect(offered).toContain(byStaff.id);
      expect(offered, "a requested receipt is not offered again").not.toContain(viaQr.id);

      const draft = await call(page, `${REQUESTS}/draft/${byStaff.id}`);
      expect(draft.status).toBe(200);
      expect(draft.body.paymentCode).toBe(byStaff.code);
      const fullName = String(draft.body.fullName);
      // A 9-digit CMND is still taken, but cannot be the invoice's Mã số thuế.
      const staffForm = { patientPaymentId: byStaff.id, fullName, nationalId: "012345678", personalAddress: "3 Đường Thử, Hà Nội" };

      const noCccd = await call(page, REQUESTS, { method: "POST", json: { ...staffForm, nationalId: null } });
      expect(noCccd.status, JSON.stringify(noCccd.body)).toBe(403);
      expect(errorCode(noCccd.body)).toBe("BlueDental:InvoiceRequest:0016");
      const noPersonalAddress = await call(page, REQUESTS, { method: "POST", json: { ...staffForm, personalAddress: " " } });
      expect(noPersonalAddress.status, "the CCCD goes out as a Mã số thuế, which needs an address").toBe(403);
      expect(errorCode(noPersonalAddress.body)).toBe("BlueDental:InvoiceRequest:0018");
      const noCompanyAddress = await call(page, REQUESTS, {
        method: "POST",
        json: { patientPaymentId: byStaff.id, isCompany: true, companyName: "Công ty E2E", taxCode: "0101234567" },
      });
      expect(noCompanyAddress.status, JSON.stringify(noCompanyAddress.body)).toBe(403);
      expect(errorCode(noCompanyAddress.body)).toBe("BlueDental:InvoiceRequest:0018");

      const keyed = await call(page, REQUESTS, {
        method: "POST",
        // No SĐT; a company line sent with Cá nhân is dropped.
        json: { ...staffForm, companyName: "Bỏ qua" },
      });
      expect(keyed.status, JSON.stringify(keyed.body)).toBe(200);
      const keyedId = String(keyed.body.id);
      created.push(keyedId);
      expect([keyed.body.companyName, keyed.body.nationalId, keyed.body.personalAddress]).toEqual([null, "012345678", "3 Đường Thử, Hà Nội"]);
      expect([keyed.body.source, keyed.body.isCompany, keyed.body.status]).toEqual([2, false, STATUS.Pending]);
      expect(keyed.body.requesterName, "staff-keyed rows name who keyed them").toBeTruthy();

      // Xử lý checks the buyer before anything is sent: a 9-digit CCCD is refused, nothing moves.
      const refused = await call(page, `${REQUESTS}/${keyedId}/process`, { method: "POST" });
      expect(refused.status, JSON.stringify(refused.body)).toBe(403);
      expect(errorCode(refused.body)).toBe("BlueDental:InvoiceRequest:0017");
      const unmoved = await call(page, `${REQUESTS}/${keyedId}`);
      expect([unmoved.body.status, unmoved.body.assigneeName]).toEqual([STATUS.Pending, null]);

      const stats = await call(page, `${REQUESTS}/stats?patientId=${byStaff.patientId}`);
      expect(Number(stats.body.pending)).toBeGreaterThanOrEqual(1);
      expect(Number(stats.body.issued)).toBeGreaterThanOrEqual(1);
      const open = await call(page, `${REQUESTS}?patientId=${byStaff.patientId}&openOnly=true&maxResultCount=50`);
      const openIds = (open.body.items as InvoiceRequest[]).map((r) => r.id);
      expect(openIds).toContain(keyedId);
      expect(openIds, "Đã xuất HĐ is not Cần xử lý").not.toContain(request.id);

      // ── ⑥ Another branch neither reads nor moves it ──────────────────────────
      const other = await browser.newContext();
      try {
        const branch2 = await other.newPage();
        await login(branch2, BRANCH2_USER);
        expect((await call(branch2, `${REQUESTS}/${keyedId}`)).status).toBe(403);
        for (const action of ["process", "withdraw"]) {
          const res = await call(branch2, `${REQUESTS}/${keyedId}/${action}`, { method: "POST", json: { reason: "e2e" } });
          expect(res.status, `branch 2 ${action}`).toBe(403);
        }
        const all = await call(branch2, `${REQUESTS}?maxResultCount=50`);
        expect((all.body.items as InvoiceRequest[]).map((r) => r.id), "Hóa đơn đỏ lists only its own branch").not.toContain(keyedId);
      } finally {
        await other.close();
      }
      // The branch-wide list (Tài chính › Hóa đơn đỏ) has it for this branch.
      const branchList = await call(page, `${REQUESTS}?maxResultCount=50`);
      expect((branchList.body.items as InvoiceRequest[]).map((r) => r.id)).toContain(keyedId);

      // ── ⑦ Hủy yêu cầu needs a reason, closes it for good and frees the receipt ──
      const withdraw = (id: string, reason: string) =>
        call(page, `${REQUESTS}/${id}/withdraw`, { method: "POST", json: { reason } });
      expect((await withdraw(keyedId, "")).status).toBe(400);
      const withdrawn = await withdraw(keyedId, "Khách đổi ý");
      expect(withdrawn.status, JSON.stringify(withdrawn.body)).toBe(200);
      expect([withdrawn.body.status, withdrawn.body.reason]).toEqual([STATUS.Withdrawn, "Khách đổi ý"]);
      await expectViewOnly(page, keyedId, STATUS.Withdrawn);

      const reopened = await call(page, REQUESTS, {
        method: "POST",
        json: { patientPaymentId: byStaff.id, isCompany: true, companyName: "Công ty Lại E2E", taxCode: "0101234567", companyAddress: "4 Đường Thử" },
      });
      expect(reopened.status, "Đã hủy yêu cầu frees the receipt").toBe(200);
      const reopenedId = String(reopened.body.id);
      created.push(reopenedId);

      // ── ⑧ Chờ xử lý is EasyInvoice's turn; Đã hủy comes back to be decided ──
      forceStatus(reopenedId, STATUS.Processing, `,"ProcessedAt"=now()`);
      await expectViewOnly(page, reopenedId, STATUS.Processing);
      forceStatus(reopenedId, STATUS.Cancelled, `,"Reason"='EasyInvoice: e2e hủy'`);
      const cancelled = await call(page, `${REQUESTS}/${reopenedId}`);
      expect([cancelled.body.status, cancelled.body.reason]).toEqual([STATUS.Cancelled, "EasyInvoice: e2e hủy"]);
      const reopenedOpen = await call(page, `${REQUESTS}?patientId=${byStaff.patientId}&openOnly=true&maxResultCount=50`);
      expect((reopenedOpen.body.items as InvoiceRequest[]).map((r) => r.id), "Đã hủy needs a decision").toContain(reopenedId);
      expect((await withdraw(reopenedId, "Khách không lấy HĐ nữa")).body.status).toBe(STATUS.Withdrawn);
    } finally {
      await withdrawAll(page, created);
    }
  });

  // P2610: a paid receipt is taken back with one of the fixed reasons, and that
  // cancel still closes its open request and voids its QR (R-915).
  test("R-915: Hủy phiếu closes its open request and voids the QR; an issued one stays", async ({ page, baseURL }) => {
    await login(page);
    await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const issuedOn = await collectOnFirstLine(page, { redInvoice: true });
    const openOn = await collectOnFirstLine(page);
    const created: string[] = [];

    try {
      // One request at Đã xuất HĐ, one waiting on EasyInvoice (Chờ xử lý), each with its QR.
      const issuedLink = await call(page, `${REQUESTS}/links/${issuedOn.id}`, { method: "POST" });
      const keyed = async (receipt: Receipt) => {
        const draft = await call(page, `${REQUESTS}/draft/${receipt.id}`);
        const res = await call(page, REQUESTS, {
          method: "POST",
          json: {
            patientPaymentId: receipt.id,
            fullName: String(draft.body.fullName),
            nationalId: "012345678915",
            personalAddress: "915 Đường Thử, Hà Nội",
          },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        created.push(String(res.body.id));
        return String(res.body.id);
      };
      const issuedId = await keyed(issuedOn);
      issue(issuedId, "0000915");
      const openId = await keyed(openOn);
      forceStatus(openId, STATUS.Processing, `,"ProcessedAt"=now()`);

      for (const receipt of [issuedOn, openOn]) {
        const res = await call(page, `${PAYMENTS_API}/${receipt.id}/cancel`, { method: "POST", json: { reasonCode: 4, reason: "e2e R-915" } });
        expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      }

      // Read back with separate GETs.
      const open = await call(page, `${REQUESTS}/${openId}`);
      expect(open.body.status, "the open request died with its receipt").toBe(STATUS.Withdrawn);
      expect(String(open.body.reason)).toMatch(/^(Phiếu thu đã bị hủy|Receipt cancelled): e2e R-915$/);
      const issued = await call(page, `${REQUESTS}/${issuedId}`);
      expect(issued.body.status, "an issued request stays as history").toBe(STATUS.Issued);
      expect(issued.body.invoiceNo).toBe("0000915");

      // The link button and the QR now say "cancelled", not "no entity".
      const link = await call(page, `${REQUESTS}/links/${openOn.id}`, { method: "POST" });
      expect(link.status).toBe(403);
      expect(errorCode(link.body)).toBe("BlueDental:InvoiceRequest:0015");
      const phone = await anonymous(baseURL ?? "http://127.0.0.1:8080");
      try {
        const form = await json(await phone.get(`${PUBLIC}/${tokenOf(String(issuedLink.body.url))}`));
        expect(form.status).toBe(403);
        expect(errorCode(form.body)).toBe("BlueDental:InvoiceRequest:0015");
      } finally {
        await phone.dispose();
      }
      await page.goto(`/invoice-request/${tokenOf(String(issuedLink.body.url))}`);
      await expect(page.getByRole("heading", { name: /Phiếu thu đã bị hủy|Receipt cancelled/ })).toBeVisible();
      await expect(page.locator("form")).toHaveCount(0);
    } finally {
      await withdrawAll(page, created);
    }
  });

  // P2910_02: Dịch vụ on the QR form is the name the receipt printed
  // ("Tên trên phiếu"), not the catalog's — and the staff draft agrees.
  test("R-1081: the QR form names the service as the receipt does", async ({ page, baseURL }) => {
    await login(page);
    const { slip } = await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();

    // Đợt 1 gives the line no name of its own: the catalog's is read.
    const plain = await collectOnFirstLine(page, { redInvoice: true });
    const plainDraft = await call(page, `${REQUESTS}/draft/${plain.id}`);
    expect(plainDraft.status, JSON.stringify(plainDraft.body)).toBe(200);
    expect(plainDraft.body.serviceName).toBe(slip.serviceName);

    // Đợt 2 comes prefilled "… – Đợt 2"; the cashier's own wording wins.
    const written = await writeOnFirstLine(page, { redInvoice: true });
    const receiptName = `${slip.serviceName} – Đợt e2e ${written.code}`;

    const named = await call(page, `${PAYMENTS_API}/${written.id}`, {
      method: "PUT",
      json: {
        ...revisionOf(written),
        redInvoiceRequested: true,
        lineTerms: [{ treatmentServiceId: written.lines[0].treatmentServiceId, receiptName, cashierDiscount: 0 }],
      },
    });
    expect(named.status, JSON.stringify(named.body)).toBe(200);
    await settleReceipt(page, written);

    const draft = await call(page, `${REQUESTS}/draft/${written.id}`);
    expect(draft.status, JSON.stringify(draft.body)).toBe(200);
    expect(draft.body.serviceName).toBe(receiptName);

    const link = await call(page, `${REQUESTS}/links/${written.id}`, { method: "POST" });
    expect(link.status, JSON.stringify(link.body)).toBe(200);
    const phone = await anonymous(baseURL ?? "http://127.0.0.1:8080");
    try {
      const form = await json(await phone.get(`${PUBLIC}/${tokenOf(String(link.body.url))}`));
      expect(form.status, JSON.stringify(form.body)).toBe(200);
      expect(form.body.serviceName).toBe(receiptName);
      expect(form.body.serviceName).not.toBe(slip.serviceName);
    } finally {
      await phone.dispose();
    }
  });

  // BA 2026-12-08: Khách hàng is required, Phiếu thu is not. Without one, Dịch
  // vụ and Số tiền are what staff type; with one, they are the receipt's. Only
  // a paid receipt (Đã thanh toán) is offered, and Chỉnh sửa may give a
  // receipt-less request one later — never change it.
  test("R-1379: a request without a receipt, typed charge, attaching a paid receipt later", async ({ page, browser }) => {
    await login(page);
    const { patientId } = await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const paid = await collectOnFirstLine(page);
    const unpaid = await writeOnFirstLine(page);
    const laterPaid = await collectOnFirstLine(page);
    const created: string[] = [];
    const create = (body: Record<string, unknown>) => call(page, REQUESTS, { method: "POST", json: body });
    const update = (id: string, body: Record<string, unknown>) =>
      call(page, `${REQUESTS}/${id}`, { method: "PUT", json: body });
    const expectRefused = (res: { status: number; body: Record<string, unknown> }, code: string, why: string) => {
      expect(res.status, `${why}: ${JSON.stringify(res.body)}`).toBe(403);
      expect(errorCode(res.body), why).toBe(code);
    };

    try {
      // ── ① Only Đã thanh toán is offered; the customer's own details prefill ──
      const options = await call(page, `${REQUESTS}/payment-options/${patientId}`);
      const offered = (options.body as unknown as { patientPaymentId: string }[]).map((o) => o.patientPaymentId);
      expect(offered).toEqual(expect.arrayContaining([paid.id, laterPaid.id]));
      expect(offered, "Chưa thanh toán is not offered").not.toContain(unpaid.id);

      const customer = await call(page, `${REQUESTS}/draft/customer/${patientId}`);
      expect(customer.status, JSON.stringify(customer.body)).toBe(200);
      const fullName = String(customer.body.fullName);
      expect(fullName.length).toBeGreaterThan(0);
      expect((await call(page, `${REQUESTS}/draft/customer/${crypto.randomUUID()}`)).status).toBe(404);

      // ── ② Create without a receipt: Khách hàng, Dịch vụ, Số tiền > 0 ─────────
      const person = { fullName, nationalId: "012345678", personalAddress: "1379 Đường Thử, Hà Nội" };
      const typed = { ...person, patientId, serviceName: "  Cạo vôi răng E2E R-1379  ", amount: 1_500_000 };
      expectRefused(await create({ ...typed, patientId: null }), "BlueDental:InvoiceRequest:0025", "no Khách hàng");
      expectRefused(await create({ ...typed, serviceName: "   " }), "BlueDental:InvoiceRequest:0019", "blank Dịch vụ");
      expectRefused(await create({ ...typed, serviceName: null }), "BlueDental:InvoiceRequest:0019", "no Dịch vụ");
      for (const amount of [null, 0, -5, 1.5]) {
        expectRefused(await create({ ...typed, amount }), "BlueDental:InvoiceRequest:0020", `Số tiền ${amount}`);
      }
      expect((await create({ ...typed, serviceName: "x".repeat(301) })).status, "Dịch vụ over 300").toBe(400);
      const unknownCustomer = await create({ ...typed, patientId: crypto.randomUUID() });
      expect(unknownCustomer.status).toBe(404);

      // A receipt must be paid, and the customer's.
      expectRefused(await create({ ...person, patientId, patientPaymentId: unpaid.id }), "BlueDental:InvoiceRequest:0023", "Chưa thanh toán");
      const patients = await call(page, `/api/v1/app/patients?MaxResultCount=20&ClinicBranchId=${paid.clinicBranchId}`);
      const otherPatient = (patients.body.items as { id: string }[]).map((p) => p.id).find((id) => id !== patientId);
      expect(otherPatient, "a second patient in the branch").toBeDefined();
      expectRefused(
        await create({ ...person, patientId: otherPatient, patientPaymentId: paid.id }),
        "BlueDental:InvoiceRequest:0024",
        "another customer's receipt",
      );

      const made = await create(typed);
      expect(made.status, JSON.stringify(made.body)).toBe(200);
      const typedId = String(made.body.id);
      created.push(typedId);
      const read = (await call(page, `${REQUESTS}/${typedId}`)).body as unknown as InvoiceRequest;
      expect([read.patientPaymentId, read.paymentCode], "no receipt, no code").toEqual([null, ""]);
      expect([read.serviceName, read.amount], "Dịch vụ trimmed, Số tiền as typed").toEqual(["Cạo vôi răng E2E R-1379", 1_500_000]);
      expect([read.status, read.source, read.fullName]).toEqual([STATUS.Pending, 2, fullName]);
      expect(made.body.clinicBranchId, "it belongs to the customer's branch").toBe(paid.clinicBranchId);
      const listed = await call(page, `${REQUESTS}?patientId=${patientId}&openOnly=true&maxResultCount=50`);
      expect((listed.body.items as InvoiceRequest[]).map((r) => r.id), "on the Hóa đơn tab").toContain(typedId);

      // Xử lý reads the buyer before anything is sent — a 9-digit CCCD stops it here too.
      expectRefused(await call(page, `${REQUESTS}/${typedId}/process`, { method: "POST" }), "BlueDental:InvoiceRequest:0017", "Xử lý");
      expect((await call(page, `${REQUESTS}/${typedId}`)).body.status).toBe(STATUS.Pending);

      // ── ③ Chỉnh sửa corrects the typed charge, with the same rules ──────────
      expectRefused(await update(typedId, { ...person, serviceName: "Sửa", amount: 0 }), "BlueDental:InvoiceRequest:0020", "edit to 0");
      expectRefused(await update(typedId, { ...person, serviceName: "", amount: 10 }), "BlueDental:InvoiceRequest:0019", "edit to blank");
      const corrected = await update(typedId, { ...person, serviceName: "Tẩy trắng E2E R-1379", amount: 2_000_000 });
      expect(corrected.status, JSON.stringify(corrected.body)).toBe(200);
      const reread = (await call(page, `${REQUESTS}/${typedId}`)).body;
      expect([reread.serviceName, reread.amount, reread.patientPaymentId]).toEqual(["Tẩy trắng E2E R-1379", 2_000_000, null]);

      // ── ④ …and may give it a paid receipt of the customer, which then rules ──
      expectRefused(await update(typedId, { ...person, patientPaymentId: unpaid.id }), "BlueDental:InvoiceRequest:0023", "attach unpaid");
      const receiptDraft = await call(page, `${REQUESTS}/draft/${paid.id}`);
      const attached = await update(typedId, { ...person, patientPaymentId: paid.id, serviceName: "Bỏ qua", amount: 1 });
      expect(attached.status, JSON.stringify(attached.body)).toBe(200);
      const withReceipt = (await call(page, `${REQUESTS}/${typedId}`)).body as unknown as InvoiceRequest;
      expect([withReceipt.patientPaymentId, withReceipt.paymentCode]).toEqual([paid.id, paid.code]);
      expect([withReceipt.serviceName, withReceipt.amount], "the receipt's charge, not the typed one").toEqual([
        String(receiptDraft.body.serviceName),
        paid.amount,
      ]);
      const after = await call(page, `${REQUESTS}/payment-options/${patientId}`);
      expect((after.body as unknown as { patientPaymentId: string }[]).map((o) => o.patientPaymentId), "a requested receipt leaves the list")
        .not.toContain(paid.id);
      expectRefused(await create({ ...person, patientId, patientPaymentId: paid.id }), "BlueDental:InvoiceRequest:0008", "second request on it");

      // Never changed, nor its charge typed over; an edit that leaves it out keeps it.
      expectRefused(await update(typedId, { ...person, patientPaymentId: laterPaid.id }), "BlueDental:InvoiceRequest:0022", "change receipt");
      const kept = await update(typedId, { ...person, serviceName: "Gõ đè", amount: 9 });
      expect(kept.status, JSON.stringify(kept.body)).toBe(200);
      expect([kept.body.patientPaymentId, kept.body.amount, kept.body.serviceName]).toEqual([paid.id, paid.amount, withReceipt.serviceName]);

      // ── ⑤ Only while it waits on staff: Chờ xử lý refuses, Đã hủy takes one ──
      const second = await create({ ...typed, serviceName: "Lấy cao răng E2E R-1379", amount: 300_000 });
      expect(second.status, JSON.stringify(second.body)).toBe(200);
      const secondId = String(second.body.id);
      created.push(secondId);
      forceStatus(secondId, STATUS.Processing, `,"ProcessedAt"=now()`);
      expectRefused(await update(secondId, { ...person, patientPaymentId: laterPaid.id }), "BlueDental:InvoiceRequest:0009", "attach on Chờ xử lý");
      forceStatus(secondId, STATUS.Cancelled, `,"Reason"='EasyInvoice: e2e hủy'`);
      const onCancelled = await update(secondId, { ...person, patientPaymentId: laterPaid.id });
      expect(onCancelled.status, JSON.stringify(onCancelled.body)).toBe(200);
      expect([onCancelled.body.patientPaymentId, onCancelled.body.amount]).toEqual([laterPaid.id, laterPaid.amount]);

      // The attached receipt binds it like any other: Hủy phiếu closes the request (R-915).
      const cancel = await call(page, `${PAYMENTS_API}/${laterPaid.id}/cancel`, { method: "POST", json: { reasonCode: 4, reason: "e2e R-1379" } });
      expect(cancel.status, JSON.stringify(cancel.body)).toBeLessThan(300);
      expect((await call(page, `${REQUESTS}/${secondId}`)).body.status).toBe(STATUS.Withdrawn);

      // ── ⑥ Another branch neither reads the customer nor files for them ──────
      const other = await browser.newContext();
      try {
        const branch2 = await other.newPage();
        await login(branch2, BRANCH2_USER);
        expect((await call(branch2, `${REQUESTS}/draft/customer/${patientId}`)).status, "branch 2 reads the customer").toBe(403);
        const foreign = await call(branch2, REQUESTS, { method: "POST", json: typed });
        expect(foreign.status, `branch 2 files a typed request: ${JSON.stringify(foreign.body)}`).toBe(403);
        expect((await call(branch2, `${REQUESTS}/${typedId}`)).status).toBe(403);
      } finally {
        await other.close();
      }
    } finally {
      await withdrawAll(page, created);
    }
  });

  // BA 2026-12-08: scanned again while the receipt's request is Mới — sent from
  // this QR, keyed by staff or signed on the iPad — the form edits it; once Xử
  // lý was pressed (Chờ xử lý, Đã xuất HĐ, Đã hủy) the page only says so. The
  // 30 days from print still bind, Hủy yêu cầu and Hủy phiếu behave as before.
  test("R-1380: the QR edits a Mới request and only says so once it was processed", async ({ page, baseURL }) => {
    await login(page);
    await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const keyedFirst = await collectOnFirstLine(page, { redInvoice: true });
    const scannedFirst = await collectOnFirstLine(page, { redInvoice: true });
    const created: string[] = [];
    const phone = await anonymous(baseURL ?? "http://127.0.0.1:8080");
    const tokenFor = async (receipt: Receipt) => {
      const link = await call(page, `${REQUESTS}/links/${receipt.id}`, { method: "POST" });
      expect(link.status, JSON.stringify(link.body)).toBe(200);
      return tokenOf(String(link.body.url));
    };
    const form = async (token: string) => (await json(await phone.get(`${PUBLIC}/${token}`))).body;
    const send = async (token: string, data: Record<string, unknown>) => json(await phone.post(`${PUBLIC}/${token}`, { data }));
    const detail = async (id: string) => (await call(page, `${REQUESTS}/${id}`)).body;
    const refusedWith = (res: { status: number; body: Record<string, unknown> }, code: string) =>
      expect([res.status, errorCode(res.body)], JSON.stringify(res.body)).toEqual([403, `BlueDental:InvoiceRequest:${code}`]);
    /** The receipt's live request (not Đã hủy yêu cầu), read from PostgreSQL. */
    const liveOf = (receipt: Receipt) =>
      sqlScalar(`select string_agg("Id"::text, ',') from bd_invoice_requests where "PatientPaymentId"='${receipt.id}' and "Status"<>${STATUS.Withdrawn}`);
    const personal = {
      isCompany: false,
      fullName: "Khách Sửa QR E2E",
      nationalId: "001080001381",
      personalAddress: "5 Đường Thử, Hà Nội",
    };

    try {
      // ── ① Staff keyed it (Mới): the QR opens on it, contact lines masked ─────
      const draft = await call(page, `${REQUESTS}/draft/${keyedFirst.id}`);
      const keyed = await call(page, REQUESTS, {
        method: "POST",
        json: {
          patientPaymentId: keyedFirst.id,
          fullName: String(draft.body.fullName),
          birthYear: 1980,
          phone: "0900001380",
          nationalId: "001080001380",
          personalAddress: "1380 Đường Thử, Hà Nội",
        },
      });
      expect(keyed.status, JSON.stringify(keyed.body)).toBe(200);
      const keyedId = String(keyed.body.id);
      created.push(keyedId);
      const keyedToken = await tokenFor(keyedFirst);

      const opened = await form(keyedToken);
      expect([opened.requestCode, opened.submitted, opened.processed, opened.expired, opened.isCompany])
        .toEqual([keyed.body.code, false, false, false, false]);
      expect([opened.fullName, opened.birthYear]).toEqual([String(draft.body.fullName), 1980]);
      expect([opened.phoneHint, opened.nationalIdHint, opened.addressHint]).toEqual(["090****380", "*********380", "***, Hà Nội"]);

      // Left blank, SĐT / CCCD / Địa chỉ keep what staff keyed; name and year are the customer's.
      const edited = await send(keyedToken, { isCompany: false, fullName: "Khách Sửa QR E2E", birthYear: 1981 });
      expect(edited.status, JSON.stringify(edited.body)).toBe(200);
      expect([edited.body.code, edited.body.updated]).toEqual([keyed.body.code, true]);
      const afterEdit = await detail(keyedId);
      expect([afterEdit.fullName, afterEdit.birthYear, afterEdit.phone, afterEdit.nationalId, afterEdit.personalAddress])
        .toEqual(["Khách Sửa QR E2E", 1981, "0900001380", "001080001380", "1380 Đường Thử, Hà Nội"]);
      expect([afterEdit.source, afterEdit.status], "still staff's, still Mới").toEqual([2, STATUS.Pending]);
      expect((await form(keyedToken)).fullName, "the form reopens on the edited name").toBe("Khách Sửa QR E2E");

      // A bad edit is refused as a first send would be, and moves nothing.
      refusedWith(await send(keyedToken, { isCompany: true, companyName: "Công ty E2E", companyAddress: "1 Đường Thử" }), "0004");
      expect((await detail(keyedId)).isCompany).toBe(false);

      // Two phones sending at once still leave one request (the row's concurrency stamp).
      const both = await Promise.all([
        send(keyedToken, { ...personal, fullName: "Điện thoại A" }),
        send(keyedToken, { ...personal, fullName: "Điện thoại B" }),
      ]);
      for (const res of both) expect([200, 409], JSON.stringify(res.body)).toContain(res.status);
      expect(both.some((res) => res.status === 200)).toBe(true);
      expect(liveOf(keyedFirst), "never a second request").toBe(keyedId);
      expect(["Điện thoại A", "Điện thoại B"]).toContain((await detail(keyedId)).fullName);

      // ── ② Loại hóa đơn switches both ways ────────────────────────────────────
      const toCompany = await send(keyedToken, {
        isCompany: true,
        companyName: "Công ty TNHH Sửa QR",
        taxCode: "0101234567",
        companyAddress: "2 Đường Công Ty, Hà Nội",
        email: "ketoan.e2e@example.com",
        wantsPaperInvoice: true,
      });
      expect(toCompany.status, JSON.stringify(toCompany.body)).toBe(200);
      const asCompany = await detail(keyedId);
      expect([asCompany.isCompany, asCompany.companyName, asCompany.phone, asCompany.nationalId, asCompany.email])
        .toEqual([true, "Công ty TNHH Sửa QR", "", null, "ketoan.e2e@example.com"]);
      const companyForm = await form(keyedToken);
      expect([companyForm.isCompany, companyForm.companyName, companyForm.taxCode, companyForm.companyAddress, companyForm.wantsPaperInvoice])
        .toEqual([true, "Công ty TNHH Sửa QR", "0101234567", "2 Đường Công Ty, Hà Nội", true]);
      expect(companyForm.emailHint, "the email stays a hint").toBe("k***@example.com");
      const blankEmail = await send(keyedToken, { isCompany: true, companyName: "Công ty TNHH Sửa QR", taxCode: "0101234567", companyAddress: "3 Đường Công Ty, Hà Nội" });
      expect(blankEmail.status, JSON.stringify(blankEmail.body)).toBe(200);
      expect([(await detail(keyedId)).email, (await detail(keyedId)).companyAddress]).toEqual(["ketoan.e2e@example.com", "3 Đường Công Ty, Hà Nội"]);

      // Back to Cá nhân: a company request holds no CCCD, so a blank one falls back to the patient's file.
      const patientCccd = sqlScalar(`select coalesce("NationalId",'') from bd_patients where "Id"='${keyedFirst.patientId}'`);
      const backToPersonal = await send(keyedToken, { isCompany: false, fullName: "Khách Sửa QR E2E", personalAddress: "4 Đường Thử, Hà Nội" });
      if (patientCccd) {
        expect(backToPersonal.status, JSON.stringify(backToPersonal.body)).toBe(200);
        expect((await detail(keyedId)).nationalId).toBe(patientCccd);
      } else {
        refusedWith(backToPersonal, "0016");
      }
      expect((await send(keyedToken, personal)).status).toBe(200);
      const asPersonal = await detail(keyedId);
      expect([asPersonal.isCompany, asPersonal.companyName, asPersonal.taxCode, asPersonal.nationalId])
        .toEqual([false, null, null, "001080001381"]);

      // ── ③ Signed on the iPad: Mới whatever made it ───────────────────────────
      sqlScalar(`update bd_invoice_requests set "Source"=3 where "Id"='${keyedId}'`);
      const fromIpad = await send(keyedToken, { ...personal, birthYear: 1982 });
      expect([fromIpad.status, fromIpad.body.updated], JSON.stringify(fromIpad.body)).toEqual([200, true]);
      expect([(await detail(keyedId)).birthYear, (await detail(keyedId)).source]).toEqual([1982, 3]);

      // ── ④ Xử lý lands after the customer opened the page: the send is refused ──
      expect((await form(keyedToken)).processed).toBe(false);
      forceStatus(keyedId, STATUS.Processing, `,"ProcessedAt"=now()`);
      refusedWith(await send(keyedToken, { ...personal, fullName: "Quá muộn" }), "0027");

      // Chờ xử lý, Đã xuất HĐ, Đã hủy: the notice, nothing of the request leaks, nothing moves.
      const processedStates: [number, string][] = [
        [STATUS.Processing, ""],
        [STATUS.Issued, `,"InvoiceNo"='0001380',"CompletedAt"=now()`],
        [STATUS.Cancelled, `,"InvoiceNo"=null,"CompletedAt"=null,"Reason"='EasyInvoice: e2e hủy'`],
      ];
      for (const [status, extra] of processedStates) {
        forceStatus(keyedId, status, extra);
        const shown = await form(keyedToken);
        expect([shown.processed, shown.submitted, shown.expired, shown.requestCode, shown.companyName], `status ${status}`)
          .toEqual([true, false, false, null, null]);
        refusedWith(await send(keyedToken, { ...personal, fullName: "Quá muộn" }), "0027");
        const unchanged = await detail(keyedId);
        expect([unchanged.status, unchanged.fullName, unchanged.birthYear], `status ${status}`).toEqual([status, "Khách Sửa QR E2E", 1982]);
      }

      // ── ⑤ Hủy yêu cầu frees the receipt: the QR is a fresh form again, as before ──
      expect((await call(page, `${REQUESTS}/${keyedId}/withdraw`, { method: "POST", json: { reason: "e2e R-1380" } })).status).toBe(200);
      const fresh = await form(keyedToken);
      expect([fresh.requestCode, fresh.submitted, fresh.processed, fresh.expired]).toEqual([null, false, false, false]);
      const anew = await send(keyedToken, personal);
      expect([anew.status, anew.body.updated], JSON.stringify(anew.body)).toEqual([200, false]);
      expect(anew.body.code).not.toBe(keyed.body.code);
      const anewId = liveOf(keyedFirst);
      created.push(anewId);
      expect((await detail(anewId)).source, "sent from the QR").toBe(1);
      // This link's own answer dropped: one answer per link, as before R-1380.
      expect((await call(page, `${REQUESTS}/${anewId}/withdraw`, { method: "POST", json: { reason: "e2e R-1380" } })).status).toBe(200);
      expect((await form(keyedToken)).submitted).toBe(true);
      refusedWith(await send(keyedToken, personal), "0013");

      // ── ⑥ The 30 days from print still bind; processed is said before expired ──
      const scannedToken = await tokenFor(scannedFirst);
      expect((await send(scannedToken, personal)).status).toBe(200);
      const scannedId = liveOf(scannedFirst);
      created.push(scannedId);
      sqlScalar(`update bd_invoice_request_links set "ExpiresAt"=now() - interval '1 minute' where "PatientPaymentId"='${scannedFirst.id}'`);
      const expired = await form(scannedToken);
      expect([expired.expired, expired.processed, expired.submitted]).toEqual([true, false, false]);
      refusedWith(await send(scannedToken, { ...personal, fullName: "Hết hạn" }), "0012");
      forceStatus(scannedId, STATUS.Processing, `,"ProcessedAt"=now()`);
      const expiredProcessed = await form(scannedToken);
      expect([expiredProcessed.processed, expiredProcessed.expired]).toEqual([true, false]);
      refusedWith(await send(scannedToken, personal), "0027");
      expect((await detail(scannedId)).fullName).toBe("Khách Sửa QR E2E");

      // ── ⑦ Hủy phiếu: the Mới request dies with its receipt and the QR says so ──
      forceStatus(scannedId, STATUS.Pending, `,"ProcessedAt"=null`);
      sqlScalar(`update bd_invoice_request_links set "ExpiresAt"=now() + interval '30 days' where "PatientPaymentId"='${scannedFirst.id}'`);
      expect((await form(scannedToken)).requestCode, "editable again before the receipt goes").toBeTruthy();
      const cancel = await call(page, `${PAYMENTS_API}/${scannedFirst.id}/cancel`, { method: "POST", json: { reasonCode: 4, reason: "e2e R-1380" } });
      expect(cancel.status, JSON.stringify(cancel.body)).toBeLessThan(300);
      expect((await detail(scannedId)).status).toBe(STATUS.Withdrawn);
      refusedWith(await json(await phone.get(`${PUBLIC}/${scannedToken}`)), "0015");
      refusedWith(await send(scannedToken, personal), "0015");
    } finally {
      await phone.dispose();
      await withdrawAll(page, created);
    }
  });
});
