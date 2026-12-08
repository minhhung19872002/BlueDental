import { expect, test, type Page } from "@playwright/test";
import { login } from "./fixtures/auth";
import { sqlScalar } from "./fixtures/chatApi";
import { call, collectOnFirstLine, openNewSlip, writeOnFirstLine } from "./fixtures/ledgerReceipt";

/**
 * F-71 Yêu cầu xuất HĐ through the screens (BA 2026-10-12, flow P1811): the
 * customer opens the QR link of a red-invoice PHIẾU THU on a phone with no
 * session and sends THÔNG TIN XUẤT HÓA ĐƠN; staff see it on the patient's Hóa
 * đơn tab as Mới, key one in for another receipt, and work both from there or
 * from Tài chính › Hóa đơn đỏ, where "+ Tạo yêu cầu" keys one in for a customer
 * picked in the dialog (BA 2026-12-08).
 *
 * Real stack only — no route interception. Nothing here sends an invoice to
 * EasyInvoice: Xử lý is pressed only on a request the server refuses before
 * sending (a 9-digit CCCD), and what only EasyInvoice's sync can produce (Đã
 * hủy, Đã xuất HĐ) is written straight into PostgreSQL.
 */

const REQUESTS = "/api/v1/app/invoice-requests";

/**
 * The notice's contact box: Địa chỉ and each hotline shown only when the
 * branch has it, the hotlines as tel: links; the colour logo on top.
 */
async function expectBranchContacts(page: Page, branch: { address: string; phone: string; phone2: string }): Promise<void> {
  await expect(page.getByRole("img", { name: /Logo Nha khoa Đức Hạnh/ })).toHaveAttribute("src", "/logo-full.png");
  const address = page.locator(".pir-qn__address");
  if (branch.address) await expect(address).toContainText(branch.address);
  else await expect(address).toHaveCount(0);
  for (const [label, number] of [["Hotline 1", branch.phone], ["Hotline 2", branch.phone2]] as const) {
    const link = page.getByRole("link", { name: new RegExp(`^${label}`) });
    if (!number) {
      await expect(link).toHaveCount(0);
      continue;
    }
    await expect(link).toHaveAttribute("href", `tel:${number.replace(/[^\d+]/g, "")}`);
  }
  await expect(page.getByText("Cảm ơn quý khách đã tin tưởng Nha khoa Đức Hạnh")).toBeVisible();
}

const rowOf = (page: Page, code: string) => page.locator("tr.ant-table-row", { hasText: code });

/** The receipt branch's Địa chỉ, Hotline 1 and Hotline 2 as stored ("" when blank). */
function branchContacts(paymentId: string): { address: string; phone: string; phone2: string } {
  expect(paymentId).toMatch(/^[0-9a-f-]{36}$/);
  const [address = "", phone = "", phone2 = ""] = sqlScalar(
    `select concat_ws('|', coalesce(trim(b."Address"), ''), coalesce(trim(b."PhoneNumber"), ''), coalesce(trim(b."SecondaryPhoneNumber"), ''))
       from bd_patient_payments p join bd_clinic_branches b on b."Id" = p."ClinicBranchId" where p."Id" = '${paymentId}'`,
  ).split("|");
  return { address, phone, phone2 };
}

/** Đã hủy / Đã xuất HĐ as EasyInvoice's sync would leave them. The id is the API's. */
function forceStatus(id: string, set: string): void {
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  sqlScalar(`update bd_invoice_requests set ${set} where "Id"='${id}'`);
}

test.describe("F-71 Yêu cầu xuất HĐ — screens", () => {
  test.setTimeout(240_000);

  test("QR page → Hóa đơn tab → staff request → P1811 buttons by status, kept after reload", async ({ page, browser }) => {
    await login(page);
    await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const viaQr = await collectOnFirstLine(page, { redInvoice: true });
    const byStaff = await collectOnFirstLine(page);
    const fromPage = await collectOnFirstLine(page);
    const created: string[] = [];

    try {
      const link = await call(page, `${REQUESTS}/links/${viaQr.id}`, { method: "POST" });
      expect(link.status, JSON.stringify(link.body)).toBe(200);
      const publicPath = new URL(String(link.body.url)).pathname;
      expect(publicPath).toMatch(/^\/invoice-request\/[A-Za-z0-9_-]{43}$/);

      // ── ① The customer's phone: no session, the receipt on top, contacts hidden ──
      const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
      let qrCode = "";
      try {
        const phone = await phoneContext.newPage();
        await phone.goto(publicPath);
        await expect(phone.getByRole("heading", { name: "Thông tin xuất hóa đơn", level: 2 })).toBeVisible();
        await expect(phone.locator(".pir-head__receipt")).toContainText(viaQr.code);
        // Loại hóa đơn (BA, R-916): Cá nhân ticked first, only the personal lines on screen.
        const kind = phone.getByRole("radiogroup", { name: "Loại hóa đơn" });
        await expect(kind.getByRole("radio", { name: "Cá nhân" })).toHaveAttribute("aria-checked", "true");
        await expect(phone.getByLabel(/^Căn cước công dân/)).toBeVisible();
        await expect(phone.getByLabel("Tên công ty")).toHaveCount(0);
        await expect(phone.getByLabel(/^Email/)).toHaveCount(0);
        await expect(phone.getByText("BẮT BUỘC phải ghi MÃ SỐ THUẾ")).toHaveCount(0);
        await expect(phone.locator(".inv-paper__field", { hasText: "Số tiền:" })).toBeVisible();
        // The CCCD is the invoice's Mã số thuế, so the address is required (P1811).
        await expect(phone.locator(".inv-paper__lined-field", { hasText: "Địa chỉ cá nhân:" }).locator(".inv-paper__required")).toBeVisible();
        // A contact on file stays hidden: blank line, no "Để trống để giữ …" hint (BA, R-914).
        await expect(phone.getByLabel(/^SĐT/)).toHaveValue("");
        await expect(phone.getByText(/Để trống để giữ/)).toHaveCount(0);

        // Công ty swaps the personal lines for the MÃ SỐ THUẾ note, the company lines and Email.
        await kind.getByRole("radio", { name: "Công ty" }).click();
        await expect(kind.getByRole("radio", { name: "Công ty" })).toHaveAttribute("aria-checked", "true");
        await expect(phone.getByText("BẮT BUỘC phải ghi MÃ SỐ THUẾ")).toBeVisible();
        await expect(phone.getByLabel(/^SĐT/)).toHaveCount(0);
        await expect(phone.getByLabel(/^Căn cước công dân/)).toHaveCount(0);
        await expect(phone.locator(".inv-paper__field", { hasText: "Số tiền:" })).toBeVisible();

        // Tên công ty, Mã số thuế and Địa chỉ công ty are required.
        await phone.getByLabel("Tên công ty").fill("Công ty TNHH E2E QR");
        await phone.getByRole("button", { name: "Gửi thông tin" }).click();
        await expect(phone.getByText("Xuất hóa đơn cho công ty cần nhập Tên công ty và Mã số thuế.").first()).toBeVisible();
        await expect(phone.getByText("Vui lòng nhập địa chỉ: hóa đơn có mã số thuế cần địa chỉ người mua.").first()).toBeVisible();

        await phone.getByLabel("Mã số thuế").fill("0101234567");
        await phone.getByLabel(/^Địa chỉ công ty/).fill("1 Đường Thử, Hà Nội");
        await phone.getByLabel(/^Email/).fill("e2e.qr.ui@example.com");
        const sent = phone.waitForResponse((res) => res.url().includes("/api/v1/public/invoice-requests/") && res.request().method() === "POST");
        await phone.getByRole("button", { name: "Gửi thông tin" }).click();
        const response = await sent;
        expect(response.status(), await response.text()).toBe(200);
        qrCode = String(((await response.json()) as { code: string }).code);
        await expect(phone.getByRole("heading", { name: "Đã gửi thông tin" })).toBeVisible();
        await expect(phone.getByText(qrCode)).toBeVisible();

        // Scanned again while Mới: the same form edits the request (R-1380). The
        // company lines come back whole, the Email stays hidden behind a masked hint.
        await phone.reload();
        await expect(phone.locator(".pir-head__intro")).toContainText(`yêu cầu xuất hóa đơn ${qrCode}`);
        await expect(kind.getByRole("radio", { name: "Công ty" })).toHaveAttribute("aria-checked", "true");
        await expect(phone.getByLabel("Tên công ty")).toHaveValue("Công ty TNHH E2E QR");
        await expect(phone.getByLabel("Mã số thuế")).toHaveValue("0101234567");
        await expect(phone.getByLabel(/^Địa chỉ công ty/)).toHaveValue("1 Đường Thử, Hà Nội");
        const email = phone.getByLabel(/^Email/);
        await expect(email).toHaveValue("");
        await expect(email).toHaveAttribute("placeholder", "e***@example.com");
        await expect(phone.getByRole("button", { name: "Gửi thông tin" })).toHaveCount(0);
        await phone.getByLabel("Tên công ty").fill("Công ty TNHH E2E QR Sửa");
        await phone.screenshot({ path: "test-results/r1380-edit-form.png", fullPage: true });
        const resent = phone.waitForResponse((res) => res.url().includes("/api/v1/public/invoice-requests/") && res.request().method() === "POST");
        await phone.getByRole("button", { name: "Cập nhật thông tin" }).click();
        const updated = await resent;
        expect(updated.status(), await updated.text()).toBe(200);
        expect(((await updated.json()) as { code: string }).code).toBe(qrCode);
        await expect(phone.getByRole("heading", { name: "Đã cập nhật thông tin" })).toBeVisible();
        await expect(phone.getByText(qrCode)).toBeVisible();
        await phone.screenshot({ path: "test-results/r1380-updated.png", fullPage: true });

        // Kept after a reload — the new name, and the Email left blank kept the old one.
        await phone.reload();
        await expect(phone.getByLabel("Tên công ty")).toHaveValue("Công ty TNHH E2E QR Sửa");
        await expect(phone.getByLabel(/^Email/)).toHaveAttribute("placeholder", "e***@example.com");

        await phone.goto(`/invoice-request/${"x".repeat(43)}`);
        await expect(phone.getByRole("heading", { name: "Liên kết không hợp lệ" })).toBeVisible();
      } finally {
        await phoneContext.close();
      }

      // ── ② It lands on the patient's Hóa đơn tab as Mới, with the tab badge ──
      await page.goto(`/patient/${viaQr.patientId}?tab=invoice`);
      const invoiceTab = page.locator("a.pill-tab", { hasText: "Hóa đơn" });
      await expect(invoiceTab.locator(".pill-tab__badge")).toHaveText(/^[1-9]\d*$/);
      await expect(page.getByRole("heading", { name: "Yêu cầu xuất hóa đơn" })).toBeVisible();
      const qrRow = rowOf(page, qrCode);
      await expect(qrRow).toBeVisible();
      await expect(qrRow).toContainText(viaQr.code);
      await expect(qrRow).toContainText("Công ty TNHH E2E QR Sửa");
      await expect(qrRow.locator(".ir-status")).toHaveText("Mới");
      // Mới offers only Xử lý (P1811), no Hủy yêu cầu.
      await expect(qrRow.getByRole("button", { name: "Xử lý", exact: true })).toBeVisible();
      await expect(qrRow.getByRole("button", { name: "Hủy yêu cầu" })).toHaveCount(0);

      // The detail is the paper sheet: company lines filled, "Không" ticked for paper.
      await qrRow.getByRole("button", { name: "Chi tiết" }).click();
      const detail = page.getByRole("dialog", { name: "Chi tiết yêu cầu xuất hóa đơn" });
      await expect(detail.locator(".inv-paper")).toContainText("0101234567");
      await expect(detail.getByText("BẮT BUỘC phải ghi MÃ SỐ THUẾ")).toBeVisible();
      await expect(detail.getByRole("checkbox", { name: "Không" })).toHaveAttribute("aria-checked", "true");
      await expect(detail.getByRole("checkbox", { name: "Có" })).toHaveAttribute("aria-checked", "false");
      await detail.locator(".ant-modal-footer").getByRole("button", { name: "Đóng" }).click();
      await expect(detail).toBeHidden();

      const listed = await call(page, `${REQUESTS}?patientId=${viaQr.patientId}&maxResultCount=50`);
      const qrListed = (listed.body.items as { id: string; code: string; patientCode: string }[]).find((r) => r.code === qrCode);
      const qrId = qrListed?.id ?? "";
      expect(qrId).not.toBe("");
      const patientCode = qrListed?.patientCode ?? "";
      created.push(qrId);

      // ── ③ Staff key one in; Cá nhân's address is required on screen too ──────
      await page.getByRole("button", { name: "Tạo yêu cầu" }).click();
      const dialog = page.getByRole("dialog", { name: /Tạo yêu cầu/ });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("combobox", { name: "Phiếu thu" }).click();
      await page.locator(".ant-select-dropdown .ant-select-item-option", { hasText: byStaff.code }).click();
      await expect(dialog.getByLabel("Họ và tên")).not.toHaveValue("");
      // Cá nhân (the default) asks the CCCD and the address, not the Email (R-916).
      await expect(dialog.getByRole("radio", { name: "Cá nhân" })).toHaveAttribute("aria-checked", "true");
      await expect(dialog.getByLabel("Email")).toHaveCount(0);
      // A 9-digit CMND is taken here, and refused at Xử lý before anything is sent.
      await dialog.getByLabel("Căn cước công dân").fill("012345678");
      const address = dialog.getByLabel(/^Địa chỉ cá nhân/);
      await address.fill("");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      await expect(dialog.getByText("Vui lòng nhập địa chỉ: hóa đơn có mã số thuế cần địa chỉ người mua.")).toBeVisible();
      await address.fill("3 Đường Thử, Hà Nội");
      const posted = page.waitForResponse((res) => res.url().endsWith(REQUESTS) && res.request().method() === "POST");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      const createdRes = await posted;
      expect(createdRes.status(), await createdRes.text()).toBe(200);
      const staffRequest = (await createdRes.json()) as { id: string; code: string };
      created.push(staffRequest.id);
      await expect(dialog).toBeHidden();
      const staffRow = rowOf(page, staffRequest.code);
      await expect(staffRow).toContainText(byStaff.code);

      // Xử lý asks first, then the server's refusal is shown and the row stays Mới.
      await staffRow.getByRole("button", { name: "Xử lý", exact: true }).click();
      const confirm = page.getByRole("dialog", { name: "Xử lý" });
      await expect(confirm).toContainText(staffRequest.code);
      await confirm.getByRole("button", { name: /Có$/ }).click();
      await expect(page.getByText("Hóa đơn cá nhân dùng CCCD làm mã số thuế: vui lòng nhập CCCD đủ 12 chữ số.")).toBeVisible();
      await expect(confirm).toBeHidden();
      await expect(staffRow.locator(".ir-status")).toHaveText("Mới");

      // ── ④ Both are still there after a reload (read back from PostgreSQL) ───
      await page.reload();
      await expect(rowOf(page, qrCode)).toBeVisible();
      await expect(rowOf(page, staffRequest.code).locator(".ir-status")).toHaveText("Mới");

      // ── ⑤ EasyInvoice cancelled one and issued the other ─────────────────────
      // The customer has the edit form open on the phone while it happens: their
      // Cập nhật is refused and the page turns into the "processed" notice (R-1380).
      const lateContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const late = await lateContext.newPage();
        await late.goto(publicPath);
        await expect(late.getByRole("button", { name: "Cập nhật thông tin" })).toBeVisible();
        forceStatus(qrId, `"Status"=5,"Reason"='EasyInvoice: e2e hủy'`);
        await late.getByLabel("Tên công ty").fill("Công ty TNHH E2E QR Muộn");
        const refused = late.waitForResponse((res) => res.url().includes("/api/v1/public/invoice-requests/") && res.request().method() === "POST");
        await late.getByRole("button", { name: "Cập nhật thông tin" }).click();
        const refusedRes = await refused;
        expect(refusedRes.status()).toBe(403);
        expect(await refusedRes.text()).toContain("BlueDental:InvoiceRequest:0027");
        // The BA's notice (mockup "Thông báo sau khi quét QR"): colour logo, the
        // text word for word, then the receipt branch's Địa chỉ and hotlines.
        await expect(late.getByRole("heading", { name: "Hóa đơn đã được xử lý" })).toBeVisible();
        await expect(
          late.getByText("Hóa đơn của quý khách đã được xử lý. Vui lòng liên hệ Nha khoa Đức Hạnh để được xử lý nếu có sai sót."),
        ).toBeVisible();
        await expect(late.locator("form")).toHaveCount(0);
        await expectBranchContacts(late, branchContacts(viaQr.id));
        await late.screenshot({ path: "test-results/r1380-processed.png", fullPage: true });
        // Đã hủy stays closed to the customer on a fresh scan too — and on a PC.
        await late.setViewportSize({ width: 1440, height: 900 });
        await late.reload();
        await expect(late.getByRole("heading", { name: "Hóa đơn đã được xử lý" })).toBeVisible();
        await expect(late.getByRole("button", { name: /Cập nhật thông tin|Gửi thông tin/ })).toHaveCount(0);
        await late.screenshot({ path: "test-results/r1380-processed-pc.png" });
      } finally {
        await lateContext.close();
      }
      forceStatus(staffRequest.id, `"Status"=4,"InvoiceNo"='0007100',"CompletedAt"=now()`);
      await page.reload();
      // Nothing of the refused edit reached the request.
      await expect(rowOf(page, qrCode)).not.toContainText("Muộn");

      // Đã hủy is red, with Xử lý lại and Hủy yêu cầu.
      const cancelledTag = rowOf(page, qrCode).locator(".ir-status");
      await expect(cancelledTag).toHaveText("Đã hủy");
      await expect(cancelledTag).toHaveClass(/ir-status--red/);
      await expect(rowOf(page, qrCode)).toContainText("EasyInvoice: e2e hủy");
      await expect(rowOf(page, qrCode).getByRole("button", { name: "Xử lý lại" })).toBeVisible();
      await expect(rowOf(page, qrCode).getByRole("button", { name: "Xử lý", exact: true })).toHaveCount(0);

      // Đã xuất HĐ is only looked at: no action button, nothing to edit in the detail.
      const issuedRow = rowOf(page, staffRequest.code);
      await expect(issuedRow.locator(".ir-status")).toHaveText("Đã xuất HĐ");
      await expect(issuedRow).toContainText("0007100");
      await expect(issuedRow.getByRole("button", { name: /Xử lý|Hủy yêu cầu/ })).toHaveCount(0);
      await issuedRow.getByRole("button", { name: "Chi tiết" }).click();
      await expect(detail).toBeVisible();
      await expect(detail.getByRole("button", { name: /Sửa|Xử lý|Hủy yêu cầu/ })).toHaveCount(0);
      await detail.locator(".ant-modal-footer").getByRole("button", { name: "Đóng" }).click();

      // Cần xử lý keeps Đã hủy (a decision is due), not Đã xuất HĐ.
      await page.getByRole("group", { name: "Lọc theo trạng thái" }).getByRole("button", { name: /Cần xử lý/ }).click();
      await expect(rowOf(page, qrCode)).toBeVisible();
      await expect(rowOf(page, staffRequest.code)).toHaveCount(0);

      // ── ⑥ Tài chính › Hóa đơn đỏ: every customer's, worked and added to ─────
      await page.locator('.app-nav-group[title="Tài chính"]').click();
      await page.locator('.app-ribbon-item[title="Hóa đơn đỏ"]').click();
      await expect(page).toHaveURL(/\/invoice-requests$/);
      await expect(page.getByRole("heading", { name: "Hóa đơn đỏ" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Khách hàng" })).toBeVisible();
      const pageRow = rowOf(page, qrCode);
      await expect(pageRow).toBeVisible();
      await expect(rowOf(page, staffRequest.code)).toBeVisible();

      // "+ Tạo yêu cầu": Khách hàng first — no receipt to pick until one is chosen —
      // then the receipt, prefilled like the patient's own dialog.
      await page.getByRole("button", { name: "Tạo yêu cầu" }).click();
      const pageDialog = page.getByRole("dialog", { name: /Tạo yêu cầu/ });
      await expect(pageDialog).toBeVisible();
      const receiptPicker = pageDialog.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: "Phiếu thu" }) });
      await expect(receiptPicker).toHaveClass(/ant-select-disabled/);
      await expect(pageDialog.getByRole("button", { name: "Lưu" })).toBeDisabled();
      const customerField = pageDialog.locator(".floating-field").filter({ hasText: "Khách hàng" }).first();
      await customerField.getByRole("combobox").click();
      await page.locator("#ss-portal-dropdown .ss-search-input").fill(patientCode);
      await page.locator("#ss-portal-dropdown [role=option]").filter({ hasText: patientCode }).first().click();
      await expect(customerField).toContainText(patientCode);
      await expect(receiptPicker).not.toHaveClass(/ant-select-disabled/);
      await pageDialog.getByRole("combobox", { name: "Phiếu thu" }).click();
      await page.locator(".ant-select-dropdown .ant-select-item-option", { hasText: fromPage.code }).click();
      await expect(pageDialog.getByLabel("Họ và tên")).not.toHaveValue("");
      await pageDialog.getByLabel("Căn cước công dân").fill("012345678912");
      await pageDialog.getByLabel(/^Địa chỉ cá nhân/).fill("4 Đường Thử, Hà Nội");
      const pagePosted = page.waitForResponse((res) => res.url().endsWith(REQUESTS) && res.request().method() === "POST");
      await pageDialog.getByRole("button", { name: "Lưu" }).click();
      const pageCreated = await pagePosted;
      expect(pageCreated.status(), await pageCreated.text()).toBe(200);
      const pageRequest = (await pageCreated.json()) as { id: string; code: string; patientId: string };
      created.push(pageRequest.id);
      expect(pageRequest.patientId).toBe(fromPage.patientId);
      await expect(pageDialog).toBeHidden();
      await expect(rowOf(page, pageRequest.code)).toContainText(fromPage.code);
      await expect(rowOf(page, pageRequest.code).locator(".ir-status")).toHaveText("Mới");

      // Opened again, the dialog starts blank — nothing of the customer or receipt just used.
      await page.getByRole("button", { name: "Tạo yêu cầu" }).click();
      await expect(pageDialog).toBeVisible();
      await expect(receiptPicker).toHaveClass(/ant-select-disabled/);
      await expect(customerField).not.toContainText(patientCode);
      await expect(pageDialog.getByLabel("Họ và tên")).toHaveValue("");
      await expect(pageDialog.getByLabel("SĐT")).toHaveValue("");
      await pageDialog.getByRole("button", { name: "Huỷ" }).click();
      await expect(pageDialog).toBeHidden();

      // Làm mới is an icon only now (BA 2026-12-08), named for screen readers and the tooltip.
      await expect(page.getByRole("button", { name: "Làm mới" })).toHaveText("");
      // Làm mới reads the list again without a page load: what the sync worker
      // changed behind the page shows up (here, a corrected invoice number).
      forceStatus(staffRequest.id, `"InvoiceNo"='0007101'`);
      await expect(rowOf(page, staffRequest.code)).toContainText("0007100");
      const refreshed = page.waitForResponse((res) => res.url().includes("/invoice-requests?") && res.ok());
      await page.getByRole("button", { name: "Làm mới" }).click();
      await refreshed;
      await expect(rowOf(page, staffRequest.code)).toContainText("0007101");

      // Hủy yêu cầu needs a reason, then the row is closed for good.
      await pageRow.getByRole("button", { name: "Hủy yêu cầu" }).click();
      const withdraw = page.getByRole("dialog", { name: new RegExp(`Hủy yêu cầu · ${qrCode}`) });
      await expect(withdraw).toBeVisible();
      const confirmWithdraw = withdraw.getByRole("button", { name: "Hủy yêu cầu" });
      await expect(confirmWithdraw, "no reason, no Hủy yêu cầu").toBeDisabled();
      await withdraw.getByLabel("Lý do hủy yêu cầu").fill("Khách không lấy HĐ nữa");
      await confirmWithdraw.click();
      await expect(withdraw).toBeHidden();
      await expect(pageRow.locator(".ir-status")).toHaveText("Đã hủy yêu cầu");
      await expect(pageRow.getByRole("button", { name: /Xử lý|Hủy yêu cầu/ })).toHaveCount(0);

      await page.reload();
      await expect(rowOf(page, qrCode).locator(".ir-status")).toHaveText("Đã hủy yêu cầu");
      await expect(rowOf(page, staffRequest.code).locator(".ir-status")).toHaveText("Đã xuất HĐ");
      await expect(rowOf(page, pageRequest.code)).toContainText(fromPage.code);

      // The customer's own request withdrawn: the QR says it was sent before (as
      // before R-1380) — the "processed" notice is only for what Xử lý touched.
      const afterWithdraw = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const phone = await afterWithdraw.newPage();
        await phone.goto(publicPath);
        await expect(phone.getByRole("heading", { name: "Đã gửi trước đó" })).toBeVisible();
        await expect(phone.getByRole("button", { name: /Cập nhật thông tin|Gửi thông tin/ })).toHaveCount(0);
        // Same frame as the processed notice, with the branch's contacts.
        await expectBranchContacts(phone, branchContacts(viaQr.id));
      } finally {
        await afterWithdraw.close();
      }
    } finally {
      for (const id of created) {
        await call(page, `${REQUESTS}/${id}/withdraw`, { method: "POST", json: { reason: "e2e cleanup" } });
      }
    }
  });

  // BA 2026-12-08: Khách hàng (required) and Phiếu thu (optional) side by side.
  // From the patient the customer is picked and locked; only Đã thanh toán
  // receipts are offered; without one Dịch vụ and Số tiền are typed, with one
  // they are the receipt's. Chỉnh sửa may add the receipt later.
  test("R-1379: Tạo yêu cầu without a receipt, typed Dịch vụ / Số tiền, receipt added on Chỉnh sửa", async ({ page }) => {
    await login(page);
    const { patientId } = await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    const paid = await collectOnFirstLine(page);
    const unpaid = await writeOnFirstLine(page);
    const patients = await call(page, `/api/v1/app/patients?MaxResultCount=20&ClinicBranchId=${paid.clinicBranchId}`);
    const people = patients.body.items as { id: string; patientCode: string; fullName: string }[];
    const customer = people.find((p) => p.id === patientId) ?? (await call(page, `/api/v1/app/patients/${patientId}`)).body;
    const customerCode = String(customer.patientCode);
    const other = people.find((p) => p.id !== patientId && p.patientCode);
    expect(other, "a second customer in the branch").toBeDefined();
    const created: string[] = [];

    try {
      // ── ① From the patient: the customer is theirs and locked, the receipt optional ──
      await page.goto(`/patient/${patientId}?tab=invoice`);
      await page.getByRole("button", { name: "Tạo yêu cầu" }).click();
      const dialog = page.getByRole("dialog", { name: /Tạo yêu cầu/ });
      await expect(dialog).toBeVisible();
      const customerField = dialog.locator(".floating-field").filter({ hasText: "Khách hàng" }).first();
      await expect(customerField).toContainText(customerCode);
      await expect(customerField.locator(".ss-wrapper")).toHaveClass(/ss-wrapper--disabled/);
      const pick = dialog.locator(".ir-pick-row");
      await expect(customerField.locator(".floating-field-required"), "Khách hàng is required").toHaveText("*");
      await expect(pick.locator(".floating-field").nth(1).locator(".floating-field-required"), "Phiếu thu is not").toHaveCount(0);
      const [customerBox, receiptBox] = [await pick.locator(".floating-field").nth(0).boundingBox(), await pick.locator(".floating-field").nth(1).boundingBox()];
      expect(Math.abs((customerBox?.y ?? 0) - (receiptBox?.y ?? 1)), "Khách hàng and Phiếu thu on one row").toBeLessThan(2);
      // The customer's own details are there before any receipt.
      await expect(dialog.getByLabel("Họ và tên")).toHaveValue(String(customer.fullName));

      // Only Đã thanh toán is offered.
      const receiptPicker = dialog.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: "Phiếu thu" }) });
      await expect(receiptPicker).not.toHaveClass(/ant-select-disabled/);
      await dialog.getByRole("combobox", { name: "Phiếu thu" }).click();
      const options = page.locator(".ant-select-dropdown:visible .ant-select-item-option");
      await expect(options.filter({ hasText: paid.code })).toHaveCount(1);
      await expect(options.filter({ hasText: unpaid.code }), "Chưa thanh toán is not offered").toHaveCount(0);
      await page.keyboard.press("Escape");

      // ── ② No receipt: Dịch vụ and Số tiền are typed, both required, Số tiền > 0 ──
      const service = dialog.getByLabel(/^Dịch vụ/);
      const amount = dialog.getByLabel(/^Số tiền/);
      await dialog.getByLabel("Căn cước công dân").fill("012345678");
      await dialog.getByLabel(/^Địa chỉ cá nhân/).fill("1379 Đường Thử, Hà Nội");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      await expect(dialog.getByText("Không chọn phiếu thu thì vui lòng nhập Dịch vụ.")).toBeVisible();
      await expect(dialog.getByText(/Không chọn phiếu thu thì Số tiền phải lớn hơn 0/)).toBeVisible();
      await amount.fill("0");
      await service.fill("Nhổ răng khôn E2E R-1379");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      await expect(dialog.getByText(/Không chọn phiếu thu thì Số tiền phải lớn hơn 0/)).toBeVisible();
      await amount.fill("1250000");
      await expect(amount).toHaveValue("1.250.000");
      const posted = page.waitForResponse((res) => res.url().endsWith(REQUESTS) && res.request().method() === "POST");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      const createdRes = await posted;
      expect(createdRes.status(), await createdRes.text()).toBe(200);
      const typed = (await createdRes.json()) as { id: string; code: string; patientPaymentId: string | null; amount: number };
      created.push(typed.id);
      expect([typed.patientPaymentId, typed.amount]).toEqual([null, 1_250_000]);
      await expect(dialog).toBeHidden();

      // The row and its detail carry no receipt (no code, no QR link to copy).
      const row = rowOf(page, typed.code);
      await expect(row.locator(".ir-status")).toHaveText("Mới");
      await expect(row).not.toContainText(paid.code);
      await row.getByRole("button", { name: "Chi tiết" }).click();
      const detail = page.getByRole("dialog", { name: "Chi tiết yêu cầu xuất hóa đơn" });
      await expect(detail.locator(".inv-paper")).toContainText("Nhổ răng khôn E2E R-1379");
      await expect(detail.locator(".inv-paper")).toContainText("1.250.000");
      await expect(detail.getByText(/^Phiếu thu:/)).toHaveCount(0);
      await expect(detail.getByRole("button", { name: "Sao chép link QR" })).toHaveCount(0);

      // ── ③ Chỉnh sửa: pick the paid receipt — its Dịch vụ / Số tiền replace the typed ones ──
      await detail.getByRole("button", { name: "Chỉnh sửa" }).click();
      const edit = page.getByRole("dialog", { name: "Sửa yêu cầu xuất hóa đơn" });
      await expect(edit).toBeVisible();
      // The closing Chi tiết hands focus back to its row button when its animation ends,
      // which would shut a dropdown opened before then.
      await expect(detail).toBeHidden();
      await expect(edit.getByLabel(/^Dịch vụ/)).toHaveValue("Nhổ răng khôn E2E R-1379");
      await expect(edit.locator(".floating-field").filter({ hasText: "Khách hàng" }).first().locator(".ss-wrapper")).toHaveClass(/ss-wrapper--disabled/);
      await edit.getByRole("combobox", { name: "Phiếu thu" }).click();
      await page.locator(".ant-select-dropdown:visible .ant-select-item-option", { hasText: paid.code }).click();
      await expect(edit.getByLabel(/^Dịch vụ/), "read from the receipt now").toHaveCount(0);
      await expect(edit.getByLabel(/^Số tiền/)).toHaveCount(0);
      await expect(edit.locator(".inv-paper")).toContainText(paid.amount.toLocaleString("vi-VN"));
      const put = page.waitForResponse((res) => res.url().includes(`${REQUESTS}/${typed.id}`) && res.request().method() === "PUT");
      await edit.getByRole("button", { name: "Lưu" }).click();
      const putRes = await put;
      expect(putRes.status(), await putRes.text()).toBe(200);
      expect(((await putRes.json()) as { patientPaymentId: string }).patientPaymentId).toBe(paid.id);
      await expect(edit).toBeHidden();

      // ── ④ Read back after a reload; the receipt can no longer be changed ──
      await page.reload();
      await expect(rowOf(page, typed.code)).toContainText(paid.code);
      await rowOf(page, typed.code).getByRole("button", { name: "Chi tiết" }).click();
      await expect(detail.getByText(`Phiếu thu: ${paid.code}`)).toBeVisible();
      await detail.getByRole("button", { name: "Chỉnh sửa" }).click();
      await expect(edit).toBeVisible();
      await expect(detail).toBeHidden();
      await expect(edit.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: "Phiếu thu" }) })).toHaveClass(/ant-select-disabled/);
      await expect(edit.getByRole("combobox", { name: "Phiếu thu" }).locator("xpath=ancestor::div[contains(@class,'ant-select')][1]")).toContainText(paid.code);
      await edit.getByRole("button", { name: "Huỷ" }).click();
      await expect(edit).toBeHidden();

      // ── ⑤ Hóa đơn đỏ: changing the customer starts the form over ────────────
      await page.goto("/invoice-requests");
      await page.getByRole("button", { name: "Tạo yêu cầu" }).click();
      const pageDialog = page.getByRole("dialog", { name: /Tạo yêu cầu/ });
      const pageCustomer = pageDialog.locator(".floating-field").filter({ hasText: "Khách hàng" }).first();
      const pickCustomer = async (code: string) => {
        await pageCustomer.getByRole("combobox").click();
        await page.locator("#ss-portal-dropdown .ss-search-input").fill(code);
        await page.locator("#ss-portal-dropdown [role=option]").filter({ hasText: code }).first().click();
        await expect(pageCustomer).toContainText(code);
      };
      await pickCustomer(customerCode);
      await expect(pageDialog.getByLabel("Họ và tên")).toHaveValue(String(customer.fullName));
      await pageDialog.getByLabel(/^Dịch vụ/).fill("Sẽ bị xóa");
      await pageDialog.getByLabel(/^Số tiền/).fill("500000");
      await pickCustomer(String(other?.patientCode));
      await expect(pageDialog.getByLabel(/^Dịch vụ/)).toHaveValue("");
      await expect(pageDialog.getByLabel(/^Số tiền/)).toHaveValue("");
      await expect(pageDialog.getByLabel("Họ và tên")).toHaveValue(String(other?.fullName));
      await pageDialog.getByRole("combobox", { name: "Phiếu thu" }).click();
      await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option", { hasText: paid.code }), "the first customer's receipts are gone").toHaveCount(0);
      await page.keyboard.press("Escape");
      await pageDialog.getByRole("button", { name: "Huỷ" }).click();
      await expect(pageDialog).toBeHidden();
    } finally {
      for (const id of created) {
        await call(page, `${REQUESTS}/${id}/withdraw`, { method: "POST", json: { reason: "e2e cleanup" } });
      }
    }
  });
});
