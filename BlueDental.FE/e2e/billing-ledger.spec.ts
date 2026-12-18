import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import * as XLSX from "xlsx";
import { pickOption } from "./fixtures/antd";
import { BRANCH2_USER, login, runId } from "./fixtures/auth";
import {
  PAYMENTS_API,
  call,
  expectReceiptPage,
  exportOnPaperInUi,
  issueReceipt,
  openNewSlip,
  RECEIPT_STATUS,
  writeOnFirstLine,
  type Receipt,
} from "./fixtures/ledgerReceipt";

/**
 * Feature: Tài chính → Thanh toán lists the receipts written with "Tạo Phiếu
 * Thanh Toán" on a treatment plan (BA note, 2026-10-06).
 *
 * The spec walks the BA's own path: a fresh slip, a receipt written on its
 * Thanh toán tab, then the list. The list is opened while the receipt is unpaid,
 * the receipt is exported — "Đã thanh toán" at once (R-1367) — and the list is
 * opened again from the menu — same document, same five-minute cache — so the
 * row only shows if "Xuất phiếu thu" invalidated it.
 *
 * Real stack only: real login, real ASP.NET Core API, real PostgreSQL.
 */

const LEDGER_API = "/api/v1/app/payment-ledger";
const ACCOUNTS_API = "/api/v1/app/payment-accounts";
const EMPTY_TEXT = "Chưa có phiếu thanh toán";
const SEARCH = "Tìm theo mã thanh toán, tên hoặc mã khách hàng...";
const METHOD_LABELS: Record<number, string> = {
  1: "Tiền mặt",
  2: "Ngân hàng",
  3: "Quẹt thẻ",
  4: "Dư nợ",
  5: "Ví momo",
};

const pad = (value: number) => String(value).padStart(2, "0");
const isoDay = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shownDay = (date: Date) =>
  `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
const vnd = (value: number) => `${value.toLocaleString("vi-VN")}`;

/** Tài chính → Thanh toán through the header menu — a route change, not a page load. */
async function openLedgerFromMenu(page: Page): Promise<void> {
  await page.locator('.app-nav-group[title="Tài chính"]').click();
  await page.locator('.app-ribbon-item[title="Thanh toán"]').click();
  await expect(page).toHaveURL(/\/billing/);
}

async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => Object.assign(window, { bdSameDocument: true }));
}

async function expectSameDocument(page: Page): Promise<void> {
  expect(await page.evaluate(() => "bdSameDocument" in window), "no reload since the mark").toBe(true);
}

function ledgerRow(page: Page, code: string): Locator {
  return page.locator(".ant-table-tbody tr.ant-table-row").filter({ hasText: code });
}

/** "Xuất Excel" as clicked: the method the request carried and the workbook's text. */
async function exportLedger(page: Page): Promise<{ method: string | null; text: string }> {
  const download = page.waitForEvent("download");
  const request = page.waitForRequest((req) => req.url().includes(`${LEDGER_API}/excel`));
  await page.getByRole("button", { name: "Xuất Excel" }).click();
  const method = new URL((await request).url()).searchParams.get("method");
  const workbook = XLSX.read(readFileSync(await (await download).path()), { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const text = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 }).flat().map(String).join("\n");
  return { method, text };
}

let receipt: Receipt | undefined;

test.describe.configure({ mode: "serial", timeout: 150_000 });

test.describe("Tài chính → Thanh toán", () => {
  test("a receipt paid by Xuất phiếu thu is listed without a reload", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    await openNewSlip(page);
    await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
    await expect(page).toHaveURL(/planTab=payment-v2/);

    // A receipt written (P2610) — not paid yet, so not listed.
    const written = await writeOnFirstLine(page);
    const paymentRow = page.locator(".pdt-table tbody tr.ant-table-row", { hasText: written.code });
    await expect(paymentRow.locator(".tp-pill")).toHaveText("Chưa thanh toán");
    await markDocument(page);

    // Fill the list's cache while the receipt is unpaid. It opens on today.
    await openLedgerFromMenu(page);
    const picker = page.locator(".bd-period");
    await expect(picker.getByRole("button", { name: "Ngày", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(picker.locator("input")).toHaveValue(shownDay(new Date()));
    await expect(page.locator(".billing-kpi-label")).toHaveText(["Tổng tiền đã thu", "Số phiếu thanh toán"]);

    // Back on the plan, open the receipt and export it: "Đã thanh toán" at once (R-1367).
    await page.goBack();
    await expect(page).toHaveURL(/planTab=payment-v2/);
    await paymentRow.getByRole("button", { name: `Xem phiếu ${written.code}`, exact: true }).click();
    await expectReceiptPage(page, written);
    const paid = await exportOnPaperInUi(page, written);
    receipt = { ...written, status: paid.status };
    expect(receipt.code).toMatch(/^TT-\d{6}-\d{6}-\d{4}\.1$/);

    // To the list through the menu: same document, and the receipt is there.
    await openLedgerFromMenu(page);
    await expectSameDocument(page);
    await page.getByPlaceholder(SEARCH).fill(receipt.code);
    const row = ledgerRow(page, receipt.code);
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(receipt.treatmentPlanCode);
    await expect(row).toContainText(METHOD_LABELS[receipt.method]);
    await expect(row.locator(".billing-ledger-amount")).toHaveText(new RegExp(`^${vnd(receipt.amount)}`));
    await expectSameDocument(page);

    // The cards read the server's totals for the search, not the page.
    const values = page.locator(".billing-kpi-value");
    await expect(values.nth(0)).toHaveText(new RegExp(`^${vnd(receipt.amount)}`));
    await expect(values.nth(1)).toHaveText("1");

    // The plan cell leads back to the receipt's Thanh toán tab.
    await row.getByRole("link").click();
    await expect(page).toHaveURL(
      new RegExp(`/patient/${receipt.patientId}/treatment-plan/${receipt.treatmentPlanId}\\?planTab=payment-v2`),
    );
  });

  test("the list persists, filters by the clinic day, and holds Thanh toán receipts only", async ({ page }) => {
    expect(receipt, "the first scenario saves the receipt").toBeDefined();
    const saved = receipt!;
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);

    // Server: today's window holds it, yesterday's does not.
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const query = (day: Date) =>
      `${LEDGER_API}?filter=${saved.code}&fromDate=${isoDay(day)}&toDate=${isoDay(day)}`;
    const inToday = await call(page, query(today));
    expect(inToday.status).toBe(200);
    expect(inToday.body.totalCount).toBe(1);
    expect(inToday.body.totalAmount).toBe(saved.amount);
    expect(((inToday.body.items as { id: string }[])[0]).id).toBe(saved.id);
    expect((await call(page, query(yesterday))).body.totalCount).toBe(0);

    // A refund on the same line is a receipt too, but not a Thanh toán one.
    const refund = await call(page, PAYMENTS_API, {
      method: "POST",
      json: {
        patientId: saved.patientId,
        clinicBranchId: saved.clinicBranchId,
        treatmentPlanId: saved.treatmentPlanId,
        treatmentServiceIds: [saved.lines[0].treatmentServiceId],
        kind: 2,
        method: 1,
        amount: 1,
        staffId: saved.staffId,
      },
    });
    expect(refund.status, "filing a refund on the paid line").toBe(200);
    try {
      const byPlan = await call(
        page,
        `${LEDGER_API}?filter=${encodeURIComponent(String(refund.body.code))}&fromDate=${isoDay(today)}&toDate=${isoDay(today)}`,
      );
      expect(byPlan.body.totalCount).toBe(0);
    } finally {
      await call(page, `${PAYMENTS_API}/${String(refund.body.id)}/cancel`, { method: "POST", json: { reason: "e2e cleanup" } });
    }

    // Screen, after a full page load.
    await page.goto("/billing");
    await page.getByPlaceholder(SEARCH).fill(saved.code);
    const row = ledgerRow(page, saved.code);
    await expect(row).toBeVisible({ timeout: 20_000 });

    const picker = page.locator(".bd-period");
    await picker.getByRole("button", { name: "Ngày trước" }).click();
    await expect(picker.locator("input")).toHaveValue(shownDay(yesterday));
    await expect(row).toHaveCount(0);
    await expect(page.getByText(EMPTY_TEXT)).toBeVisible();

    await picker.getByRole("button", { name: "Tháng", exact: true }).click();
    await expect(picker.locator("input")).toHaveValue(`${pad(today.getMonth() + 1)}/${today.getFullYear()}`);
    await expect(row).toBeVisible();
  });

  // R-1071: one method at a time, and the cards and the Excel follow it.
  test("Phương thức thanh toán narrows the list, both cards and the Excel to one method", async ({ page }) => {
    expect(receipt).toBeDefined();
    const saved = receipt!;
    const other = saved.method === 2 ? 1 : 2;
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);

    // Server: the method is part of the query, so the totals follow it.
    const byMethod = (method: number) => call(page, `${LEDGER_API}?filter=${saved.code}&method=${method}`);
    const own = await byMethod(saved.method);
    expect(own.status).toBe(200);
    expect(own.body.totalCount).toBe(1);
    expect(own.body.totalAmount).toBe(saved.amount);
    const elsewhere = await byMethod(other);
    expect(elsewhere.status).toBe(200);
    expect(elsewhere.body.totalCount).toBe(0);
    expect(elsewhere.body.totalAmount).toBe(0);
    expect((await byMethod(99)).status, "a method the clinic does not take").toBe(400);

    await page.goto("/billing");
    await page.getByPlaceholder(SEARCH).fill(saved.code);
    const row = ledgerRow(page, saved.code);
    await expect(row).toBeVisible({ timeout: 20_000 });
    const values = page.locator(".billing-kpi-value");

    // The options come in the plan's payment-dialog order.
    const select = page.getByRole("combobox", { name: "Phương thức thanh toán" });
    await select.click();
    await expect(page.locator(".ant-select-dropdown:visible .ant-select-item-option")).toHaveText([
      "Tiền mặt",
      "Ngân hàng",
      "Ví momo",
      "Quẹt thẻ",
      "Dư nợ",
    ]);
    await page.keyboard.press("Escape");

    // Another method: the row, both cards and the Excel all drop the receipt.
    await pickOption(page, select, METHOD_LABELS[other]);
    await expect(row).toHaveCount(0);
    await expect(page.getByText(EMPTY_TEXT)).toBeVisible();
    await expect(values.nth(0)).toHaveText(/^0/);
    await expect(values.nth(1)).toHaveText("0");
    const otherExport = await exportLedger(page);
    expect(otherExport.method).toBe(String(other));
    expect(otherExport.text).not.toContain(saved.code);

    // Its own method brings all three back.
    await pickOption(page, select, METHOD_LABELS[saved.method]);
    await expect(row).toBeVisible();
    await expect(values.nth(0)).toHaveText(new RegExp(`^${vnd(saved.amount)}`));
    await expect(values.nth(1)).toHaveText("1");
    const ownExport = await exportLedger(page);
    expect(ownExport.method).toBe(String(saved.method));
    expect(ownExport.text).toContain(saved.code);

    // Cleared, every method is listed again.
    await pickOption(page, select, METHOD_LABELS[other]);
    await expect(row).toHaveCount(0);
    await select.hover();
    await page.locator(".billing-toolbar .ant-select-clear").click();
    await expect(row).toBeVisible();
    await expect(values.nth(1)).toHaveText("1");
  });

  test("Xem opens the receipt sheet and Xuất hoá đơn the e-invoice draft for that receipt", async ({ page }) => {
    expect(receipt).toBeDefined();
    const saved = receipt!;
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);

    // The server offers the e-invoice: nothing is billed on this slip yet.
    const listed = await call(page, `${LEDGER_API}?filter=${saved.code}`);
    expect((listed.body.items as { canIssueEInvoice: boolean }[])[0].canIssueEInvoice).toBe(true);

    await page.goto("/billing");
    await page.getByPlaceholder(SEARCH).fill(saved.code);
    const row = ledgerRow(page, saved.code);
    await expect(row).toBeVisible({ timeout: 20_000 });

    // 👁 — the plan tab's own "Chi tiết phiếu", read off the receipt's slip.
    await row.getByRole("button", { name: `Xem phiếu ${saved.code}` }).click();
    const detail = page.getByRole("dialog", { name: "Chi tiết phiếu" });
    await expect(detail).toBeVisible({ timeout: 20_000 });
    await expect(detail.locator(".pdt-receipt-head")).toContainText(saved.code);
    await expect(detail.locator(".pdt-receipt-table tbody tr.ant-table-row")).toHaveCount(saved.lines.length);
    await expect(detail.locator(".pdt-receipt-sum")).toContainText(vnd(saved.amount));
    await expect(detail.getByRole("button", { name: "In phiếu thu" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();

    // 📄 — the e-invoice dialog, drafted from this receipt alone. Not issued:
    // that would reach the provider.
    const drafted = page.waitForResponse(
      (res) => res.url().includes("/api/v1/app/e-invoices/draft") && res.url().includes(saved.id),
    );
    await row.getByRole("button", { name: `Xuất hóa đơn điện tử cho phiếu ${saved.code}` }).click();
    expect((await drafted).ok()).toBeTruthy();
    const invoice = page.getByRole("dialog", { name: "Hóa đơn" });
    await expect(invoice).toBeVisible();
    await expect(invoice.locator("tbody tr.ant-table-row").first()).toBeVisible();
    await expect(invoice.getByRole("button", { name: "Lưu Nháp" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(invoice).toBeHidden();
  });

  test("another branch does not see the receipt", async ({ page }) => {
    expect(receipt).toBeDefined();
    await login(page, BRANCH2_USER);
    const listed = await call(page, `${LEDGER_API}?filter=${receipt!.code}`);
    expect(listed.status).toBe(200);
    expect(listed.body.totalCount).toBe(0);
    expect(listed.body.totalAmount).toBe(0);
  });

  // P2610: a receipt is written "Chưa thanh toán" and counts only once it is
  // exported, which makes it "Đã thanh toán" (R-1367). The ledger lists money that is in, so a
  // new receipt is not listed until then; a paid one is not taken back by a
  // cancel that names no fixed reason.
  test("a paid receipt stays listed; a new one is listed only once it is paid", async ({ page }) => {
    expect(receipt).toBeDefined();
    const saved = receipt!;
    await login(page);
    const refused = await call(page, `${PAYMENTS_API}/${saved.id}/cancel`, { method: "POST", json: { reason: "e2e" } });
    expect(refused.status).toBe(403);
    expect((refused.body.error as { code: string }).code).toBe("BlueDental:Billing:0099");
    expect((await call(page, `${LEDGER_API}?filter=${saved.code}`)).body.totalCount).toBe(1);

    const written = await call(page, PAYMENTS_API, {
      method: "POST",
      json: {
        patientId: saved.patientId,
        clinicBranchId: saved.clinicBranchId,
        treatmentPlanId: saved.treatmentPlanId,
        treatmentServiceIds: [saved.lines[0].treatmentServiceId],
        splitMode: 1,
        items: [],
        kind: 1,
        method: 1,
        amount: 1,
        staffId: saved.staffId,
      },
    });
    expect(written.status, JSON.stringify(written.body)).toBe(200);
    expect(written.body.status).toBe(RECEIPT_STATUS.Pending);
    const code = String(written.body.code);
    const listedCount = async () => (await call(page, `${LEDGER_API}?filter=${code}`)).body.totalCount;
    expect(await listedCount()).toBe(0);
    await issueReceipt(page, { id: String(written.body.id), clinicBranchId: String(written.body.clinicBranchId) });
    expect(await listedCount(), "exported is paid").toBe(1);
    // ✓ is only for receipts exported before R-1367: this one is paid already.
    const confirmed = await call(page, `${PAYMENTS_API}/${String(written.body.id)}/confirm`, { method: "PUT" });
    expect((confirmed.body.error as { code: string }).code).toBe("BlueDental:Billing:0096");
    expect(await listedCount()).toBe(1);
    await page.goto("/billing");
    await page.getByPlaceholder(SEARCH).fill(code);
    await expect(ledgerRow(page, code)).toBeVisible({ timeout: 20_000 });
  });

  // R-1387 (BA 2026-12-14): under "Ngân hàng" the bank's name and account
  // number, under "Ví momo" the wallet's holder — read from Danh mục as it is
  // now, so an account deleted since still names itself. Cash has no line.
  test("Ngân hàng and Ví momo name the account the money went to; Tiền mặt has no second line", async ({ page }) => {
    expect(receipt).toBeDefined();
    const saved = receipt!;
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);

    const tag = runId();
    const bank = { bankName: `NH e2e ${tag}`, accountNumber: "9704001387", holderName: `CTY E2E ${tag}` };
    const wallet = { holderName: `VI E2E ${tag}`, phoneNumber: "0900001387" };
    const account = async (kind: 1 | 2, extra: Record<string, string>) => {
      const created = await call(page, ACCOUNTS_API, {
        method: "POST",
        json: { clinicBranchId: saved.clinicBranchId, kind, ...extra },
      });
      expect(created.status, JSON.stringify(created.body)).toBe(200);
      return String(created.body.id);
    };
    const bankId = await account(2, bank);
    const walletId = await account(1, wallet);
    const accountIds = [bankId, walletId];

    try {
      // One 1 ₫ receipt per account on the slip's line, exported so it is listed.
      const paidBy = async (method: number, paymentAccountId: string) => {
        const written = await call(page, PAYMENTS_API, {
          method: "POST",
          json: {
            patientId: saved.patientId,
            clinicBranchId: saved.clinicBranchId,
            treatmentPlanId: saved.treatmentPlanId,
            treatmentServiceIds: [saved.lines[0].treatmentServiceId],
            splitMode: 1,
            items: [],
            kind: 1,
            method,
            amount: 1,
            staffId: saved.staffId,
            paymentAccountId,
          },
        });
        expect(written.status, JSON.stringify(written.body)).toBe(200);
        await issueReceipt(page, { id: String(written.body.id), clinicBranchId: saved.clinicBranchId });
        return String(written.body.code);
      };
      const bankCode = await paidBy(2, bankId);
      const walletCode = await paidBy(5, walletId);

      // The bank account is deleted in Danh mục afterwards: the receipt still names it.
      expect((await call(page, `${ACCOUNTS_API}/${bankId}`, { method: "DELETE" })).status).toBe(204);
      accountIds.shift();

      // Server: the account on each item, none on cash.
      const itemOf = async (code: string) =>
        ((await call(page, `${LEDGER_API}?filter=${code}`)).body.items as { account: unknown }[])[0];
      expect((await itemOf(bankCode)).account).toEqual({
        holderName: bank.holderName,
        bankName: bank.bankName,
        accountNumber: bank.accountNumber,
      });
      expect((await itemOf(walletCode)).account).toMatchObject({ holderName: wallet.holderName });
      expect((await itemOf(saved.code)).account).toBeNull();

      // Screen: the second line under the method.
      await page.goto("/billing");
      const methodCell = async (code: string) => {
        await page.getByPlaceholder(SEARCH).fill(code);
        const row = ledgerRow(page, code);
        await expect(row).toBeVisible({ timeout: 20_000 });
        return row.locator("td").filter({ hasText: /^(Tiền mặt|Ngân hàng|Ví momo)/ });
      };
      const bankCell = await methodCell(bankCode);
      await expect(bankCell.locator("div").first()).toHaveText("Ngân hàng");
      await expect(bankCell.locator(".billing-ledger-sub")).toHaveText(`${bank.bankName} · ${bank.accountNumber}`);
      const walletCell = await methodCell(walletCode);
      await expect(walletCell.locator("div").first()).toHaveText("Ví momo");
      await expect(walletCell.locator(".billing-ledger-sub")).toHaveText(wallet.holderName);
      const cashCell = await methodCell(saved.code);
      await expect(cashCell).toHaveText(METHOD_LABELS[saved.method]);
      await expect(cashCell.locator(".billing-ledger-sub")).toHaveCount(0);
    } finally {
      for (const id of accountIds) await call(page, `${ACCOUNTS_API}/${id}`, { method: "DELETE" });
    }
  });
});
