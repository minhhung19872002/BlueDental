import { expect, test, type Locator, type Page } from "@playwright/test";
import { login } from "./fixtures/auth";
import {
  call,
  CREATE_RECEIPT,
  expectReceiptPage,
  money,
  createSlipViaApi,
  openNewSlip,
  PAYMENTS_API,
  RECEIPT_STATUS,
  settleReceipt,
  type Receipt,
} from "./fixtures/ledgerReceipt";

/**
 * R-907 (owner 2026-10-12): "In Hóa Đơn" on the slip and the "Hóa đơn" icon on
 * its row open "Tạo phiếu thanh toán" — not the e-invoice dialog. The dialog
 * walks ① Chọn số phiếu → ② Chọn dịch vụ → ③ Thông tin thanh toán. Since F-101
 * ① is a checklist of the patient's slips (one receipt may pay several):
 * "Còn nợ" lists the owing ones, "Tất cả" the paid ones too, which cannot be
 * ticked. It totals the ticked services, stores
 * "Xuất hóa đơn đỏ" as a flag (nothing is sent to EasyInvoice), and on
 * "Tạo phiếu thanh toán" writes the receipt "Chưa thanh toán" (P2610, R-1043)
 * and lands on its page, Tài chính → Phiếu thu (R-1045). The money counts only
 * once exported and ✓ "Đã thanh toán".
 *
 * Real stack only: real login, a fresh slip through the real dialogs, the
 * receipt through the real API into PostgreSQL, read back with a separate GET.
 */

type StoredReceipt = Receipt & { redInvoiceRequested: boolean };

const SLIP_SEARCH = "Tìm mã phiếu, ngày, dịch vụ...";

/** The checklist's row for one slip (F-101). */
function slipItem(dialog: Locator, code: string): Locator {
  return dialog.locator(".pd-newpay-slipitem", { hasText: code });
}

async function storedReceipt(page: Page, receipt: Receipt): Promise<StoredReceipt | undefined> {
  const listed = await call(
    page,
    `${PAYMENTS_API}?patientId=${receipt.patientId}&includePending=true&maxResultCount=1000`,
  );
  return ((listed.body.items ?? []) as StoredReceipt[]).find((item) => item.id === receipt.id);
}

test("In Hóa Đơn → Tạo phiếu thanh toán: slip, owing services, totals, red-invoice flag, receipt page", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await openNewSlip(page);

  // ── Opened from the slip: ① is done, the slip's owing line is listed ──────
  await page.getByRole("button", { name: "In Hóa Đơn" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
  await expect(dialog).toBeVisible();
  // The slip it was opened from is ticked in the checklist.
  const ticked = dialog.locator(".pd-newpay-slipitem--on");
  await expect(ticked).toHaveCount(1);
  const slipCode = (await ticked.locator(".pd-newpay-slipitem-code").innerText()).trim();
  expect(slipCode).toMatch(/^DT\d+$/);
  // Seven steps (owner 2026-10-27): the dialog's two, then the receipt's journey.
  const steps = dialog.locator(".step-track-item");
  await expect(steps.locator(".step-track-label")).toHaveText([
    "Chọn số phiếu",
    "Chọn dịch vụ",
    "Tạo phiếu thu",
    "Khách kiểm tra",
    "Khách đồng ý & ký",
    "Kế toán kiểm tra",
    "Xuất phiếu thu",
  ]);
  await expect(dialog.locator(".step-track-item--done .step-track-label")).toHaveText(["Chọn số phiếu"]);
  await expect(dialog.locator(".step-track-item--current")).toContainText("Chọn dịch vụ");

  const cards = dialog.locator(".pd-newpay-lines > li");
  await expect(cards).toHaveCount(1);
  const card = cards.first();
  await expect(card).toContainText("Số lượng: 1");
  await expect(card).toContainText("Đã thanh toán: 0");
  const due = money(await card.locator(".pd-newpay-due").innerText());
  expect(due).toBeGreaterThan(0);
  await expect(dialog.getByText("Bạn cần chọn ít nhất 1 dịch vụ")).toBeVisible();

  // ── The checklist: search box, this slip owing exactly the card's due ────
  await dialog.getByPlaceholder(SLIP_SEARCH).fill(slipCode);
  const slipRow = slipItem(dialog, slipCode);
  await expect(slipRow).toHaveCount(1);
  await expect(slipRow).toContainText("1 dịch vụ");
  expect(money(await slipRow.locator(".pd-newpay-slipbadge--owing").innerText())).toBe(due);
  await expect(dialog.locator(".pd-newpay-group", { hasText: slipCode })).toContainText("0/1 dịch vụ đã chọn");
  await expect(cards).toHaveCount(1);

  // ── ② ticked: the card lights up, the totals follow, the amount fills ────
  await dialog.getByRole("checkbox", { name: "Chọn Tất Cả", exact: true }).check();
  await expect(card).toHaveClass(/pd-newpay-card--on/);
  await expect(dialog.locator(".step-track-item--done .step-track-label")).toHaveText(["Chọn số phiếu", "Chọn dịch vụ"]);
  await expect(dialog.locator(".step-track-item--current")).toContainText("Tạo phiếu thu");
  const debtToPay = dialog.locator(".pd-newpay-fact", { hasText: "Còn nợ cần thanh toán" });
  expect(money(await debtToPay.innerText())).toBe(due);
  await expect(dialog.getByText("Tự động bằng tổng còn nợ của các dịch vụ đã chọn")).toBeVisible();
  await expect.poll(async () => money(await dialog.locator(".pd-newpay-amount").inputValue())).toBe(due);

  // ── ③ Xuất hóa đơn đỏ is only remembered; the receipt opens on its page ──
  await dialog.getByRole("checkbox", { name: "Xuất hóa đơn đỏ" }).check();
  await expect(dialog.getByRole("button", { name: / Lưu$|^Lưu$/ })).toHaveCount(0);
  // Written at once — no question — and no PDF any more: its page instead.
  const saved = page.waitForResponse(
    (res) => res.url().includes(PAYMENTS_API) && res.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: CREATE_RECEIPT }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBeTruthy();
  const receipt = (await response.json()) as StoredReceipt;
  expect(receipt.status).toBe(RECEIPT_STATUS.Pending);
  expect(receipt.redInvoiceRequested).toBe(true);
  expect(receipt.amount).toBe(due);
  await expect(dialog).toBeHidden();
  await expectReceiptPage(page, receipt);
  await expect(page.locator(".rcpt-pill")).toHaveText("Chưa thanh toán");
  await expect(page.locator(".rcpt-sheet")).toContainText(`(${slipCode})`);

  // ── Persisted: a separate GET after a reload reads the same flag ─────────
  await page.reload();
  await expectReceiptPage(page, receipt);
  await expect.poll(async () => (await storedReceipt(page, receipt))?.redInvoiceRequested).toBe(true);
  expect((await storedReceipt(page, receipt))?.status).toBe(RECEIPT_STATUS.Pending);
  // Back to the slip it was written from.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/treatment-plan/${receipt.treatmentPlanId}`));
  await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
  const row = page.locator(".ant-table-row", { hasText: receipt.code });
  await expect(row.locator(".tp-pill")).toHaveText("Chưa thanh toán");

  // Exported and ✓: now the money is in (P2610).
  await settleReceipt(page, receipt);
  await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
  await expect(row.locator(".tp-pill")).toHaveText("Đã thanh toán");

  // ── Paid in full at ✓, the slip drops out of every other slip's picker ───
  // The patient's Kế hoạch điều trị tab, keeping the branch the URL names.
  const list = new URL(page.url());
  list.pathname = `/patient/${receipt.patientId}`;
  list.searchParams.delete("planTab");
  list.searchParams.set("tab", "treatment-plan");
  await page.goto(list.toString());
  const planRows = page.locator(".tp-table .tp-code");
  await expect(planRows.first()).toBeVisible({ timeout: 20_000 });
  const codes = (await planRows.allInnerTexts()).map((code) => code.trim());
  const other = codes.find((code) => code !== slipCode);
  test.skip(!other, "the patient has no other slip to open the dialog from");
  // The receipt icon lands on that slip's Thanh toán tab (R-1042); the dialog opens there.
  await page.getByRole("button", { name: `Phiếu thu ${other}` }).click();
  await expect(page).toHaveURL(/planTab=payment-v2/);
  await page.getByRole("button", { name: "Tạo Phiếu Thanh Toán" }).click();
  const next = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
  await expect(next).toBeVisible();
  await next.getByPlaceholder(SLIP_SEARCH).fill(slipCode);
  // "Còn nợ" leaves it out; "Tất cả" shows it paid in full, not tickable.
  await expect(slipItem(next, slipCode)).toHaveCount(0);
  await next.getByText("Tất cả", { exact: true }).click();
  const paidRow = slipItem(next, slipCode);
  await expect(paidRow).toContainText("Đã thanh toán đủ");
  await expect(paidRow.locator("input[type=checkbox]")).toBeDisabled();
});

/** The local calendar day `offset` days from today, as "YYYY-MM-DD" and "DD/MM/YYYY". */
function dayFromToday(offset: number): { iso: string; shown: string } {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  const dd = String(day.getDate()).padStart(2, "0");
  const mm = String(day.getMonth() + 1).padStart(2, "0");
  return { iso: `${day.getFullYear()}-${mm}-${dd}`, shown: `${dd}/${mm}/${day.getFullYear()}` };
}

/** The PHIẾU THU sheet reads the payment day, not the day it was written. */
async function expectSheetDated(page: Page, day: { iso: string; shown: string }): Promise<void> {
  const [year, month, date] = day.iso.split("-").map(Number);
  await expect(page.locator(".rcpt-sheet-date")).toHaveText(`Ngày ${date} tháng ${month} năm ${year}`);
  await expect(page.locator(".rcpt-sheet")).toContainText(`Thanh toán điều trị ngày ${day.shown}`);
}

/** The clinic's calendar day (UTC+7) of a stored instant. */
const clinicDay = (instant: string) =>
  new Date(instant).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

test("Ngày thanh toán: a past day is picked, saved, shown and listed; a later day is refused", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await openNewSlip(page);

  const today = dayFromToday(0);
  const past = dayFromToday(-3);
  const tomorrow = dayFromToday(1);

  // ── Opens on today; Nội dung follows the picked day ──────────────────────
  await page.getByRole("button", { name: "In Hóa Đơn" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
  await expect(dialog).toBeVisible();
  const dateBox = dialog.getByLabel("Ngày thanh toán");
  await expect(dateBox).toHaveValue(today.shown);
  await expect(dialog).toContainText(`Thanh toán điều trị ngày ${today.shown}`);

  await dateBox.click();
  const panel = page.locator(".ant-picker-dropdown:visible");
  await expect(panel.locator(`td[title="${tomorrow.iso}"]`)).toHaveClass(/ant-picker-cell-disabled/);
  await panel.locator(`td[title="${past.iso}"]`).click();
  await expect(dateBox).toHaveValue(past.shown);
  await expect(dialog).toContainText(`Thanh toán điều trị ngày ${past.shown}`);

  // ── Saved with that day; the PHIẾU THU sheet is dated with it too ───────
  // Half the line, so it still owes for the server check at the end.
  await dialog.getByRole("checkbox", { name: "Chọn Tất Cả", exact: true }).check();
  const due = money(await dialog.locator(".pd-newpay-lines > li .pd-newpay-due").first().innerText());
  await dialog.locator(".pd-newpay-amount").fill(String(Math.max(2, Math.floor(due / 2))));
  const saved = page.waitForResponse(
    (res) => res.url().endsWith(PAYMENTS_API) && res.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: CREATE_RECEIPT }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBeTruthy();
  const receipt = (await response.json()) as StoredReceipt & { paidAt: string; creationTime: string };
  expect(clinicDay(receipt.paidAt)).toBe(past.iso);
  expect(clinicDay(receipt.creationTime)).toBe(today.iso);
  await expect(dialog).toBeHidden();
  await expectReceiptPage(page, receipt);
  await expectSheetDated(page, past);

  // ── ✓ later keeps the picked day: revenue is dated by it, not by ✓ ──────
  const settled = (await settleReceipt(page, receipt)) as Receipt & { paidAt: string };
  expect(clinicDay(settled.paidAt)).toBe(past.iso);

  // ── Persisted: after a reload, a separate GET and the Thanh toán tab ─────
  await page.reload();
  await expectSheetDated(page, past);
  await page.goBack();
  const stored = (await storedReceipt(page, receipt)) as (StoredReceipt & { paidAt: string }) | undefined;
  expect(stored && clinicDay(stored.paidAt)).toBe(past.iso);
  await page.getByRole("tab", { name: "Thanh toán", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Ngày thanh toán" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Ngày tạo", exact: true })).toHaveCount(0);
  const row = page.locator(".ant-table-row", { hasText: receipt.code });
  // The day only, no clock time (owner 2026-10-14); after Mã thanh toán and Số phiếu điều trị (F-101).
  await expect(row.locator("td").nth(2)).toHaveText(past.shown);

  // "Xem phiếu" says the same: its page is dated by the picked day.
  await row.getByRole("button", { name: `Xem phiếu ${receipt.code}` }).click();
  await expectReceiptPage(page, receipt);
  await expectSheetDated(page, past);
  await page.goBack();

  // ── The server refuses a later day whatever the picker allows ────────────
  const future = await call(page, PAYMENTS_API, {
    method: "POST",
    json: {
      patientId: receipt.patientId,
      clinicBranchId: receipt.clinicBranchId,
      treatmentPlanId: receipt.treatmentPlanId,
      treatmentServiceIds: [receipt.lines[0].treatmentServiceId],
      splitMode: 1,
      items: [],
      kind: 1,
      method: 1,
      amount: 1,
      staffId: receipt.staffId,
      paidAt: `${tomorrow.iso}T10:00:00+07:00`,
    },
  });
  expect(future.status).toBe(403);
  expect((future.body.error as { code?: string } | undefined)?.code).toBe("BlueDental:Billing:0094");
});

/**
 * F-101 (BA 2026-12-17): one receipt pays services of several slips of the
 * patient. Written from the patient's "Phiếu thanh toán" tab, it is numbered
 * TT-YYMMDD-{6 số mã BN}-xxxx.{số phiếu}, names every slip — one per line,
 * each a link to that slip's Thanh toán tab, the code itself plain — and a
 * slip on a live shared receipt cannot be deleted (Treatment:0070).
 */
test("Phiếu thu nhiều phiếu điều trị: tab Phiếu thanh toán, mã TT-….2, cột Số phiếu điều trị, chặn xoá phiếu", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const { patientId, slip: first } = await openNewSlip(page);
  const second = await createSlipViaApi(page, patientId, [24]);

  // ── The patient's "Phiếu thanh toán" tab, keeping the branch the URL names ─
  const tab = new URL(page.url());
  tab.pathname = `/patient/${patientId}`;
  tab.searchParams.delete("planTab");
  tab.searchParams.set("tab", "payment-slips");
  await page.goto(tab.toString());
  await expect(page.getByRole("link", { name: "Phiếu thanh toán", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tạo phiếu thanh toán" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".pd-newpay-slipitem--on")).toHaveCount(0);

  // ── ① both slips ticked, ② every service of both ─────────────────────────
  for (const slip of [first, second]) {
    const item = slipItem(dialog, slip.code);
    await expect(item.locator(".pd-newpay-slipbadge--owing")).toBeVisible();
    await item.click();
    await expect(item).toHaveClass(/pd-newpay-slipitem--on/);
  }
  await expect(dialog.locator(".pd-newpay-group")).toHaveCount(2);
  for (const slip of [first, second]) {
    await dialog.getByRole("checkbox", { name: `Chọn tất cả dịch vụ của phiếu ${slip.code}` }).check();
    await expect(dialog.locator(".pd-newpay-group", { hasText: slip.code })).toContainText("1/1 dịch vụ đã chọn");
  }
  const total = first.price + second.price;
  await expect.poll(async () => money(await dialog.locator(".pd-newpay-amount").inputValue())).toBe(total);

  const saved = page.waitForResponse(
    (res) => res.url().endsWith(PAYMENTS_API) && res.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: CREATE_RECEIPT }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBeTruthy();
  const receipt = (await response.json()) as Receipt & { treatmentPlans: { id: string; code: string }[] };
  expect(receipt.code).toMatch(/^TT-\d{6}-\d{6}-\d{4}\.2$/);
  expect(receipt.amount).toBe(total);
  expect(receipt.treatmentPlans.map((plan) => plan.id).sort()).toEqual([first.id, second.id].sort());
  await expectReceiptPage(page, receipt);
  await expect(page.locator(".rcpt-sheet")).toContainText(first.code);
  await expect(page.locator(".rcpt-sheet")).toContainText(second.code);

  // ── Exported and ✓ — the ledger, like /billing, lists money taken (P2610) ─
  const settled = await settleReceipt(page, receipt);
  expect(settled.status).toBe(RECEIPT_STATUS.Completed);

  // ── Listed on the tab after a reload: plain code, one link per slip ───────
  await page.goto(tab.toString());
  await page.reload();
  const row = page.locator(".ant-table-row", { hasText: receipt.code });
  await expect(row).toHaveCount(1, { timeout: 20_000 });
  await expect(row.locator(".billing-ledger-code")).toHaveText(receipt.code);
  await expect(row.getByRole("link", { name: receipt.code })).toHaveCount(0);
  const links = row.locator(".receipt-slip-links a");
  await expect(links).toHaveText([first.code, second.code].sort());
  // Only this patient's receipts: every row names the patient code the TT code carries.
  const patientDigits = receipt.code.split("-")[2];
  await expect(page.locator(".ant-table-row", { hasNotText: patientDigits })).toHaveCount(0);

  // ── The second slip's Thanh toán tab names both, the code plain ──────────
  await row.getByRole("link", { name: second.code }).click();
  await expect(page).toHaveURL(new RegExp(`/treatment-plan/${second.id}.*planTab=payment-v2`));
  await expect(page.getByRole("columnheader", { name: "Số phiếu điều trị" })).toBeVisible();
  const slipRow = page.locator(".ant-table-row", { hasText: receipt.code });
  await expect(slipRow.locator(".receipt-slip-links a")).toHaveCount(2);
  await expect(slipRow.getByRole("link", { name: receipt.code })).toHaveCount(0);
  await expect(slipRow).toContainText("Tổng phiếu thu");

  // ── Deleting either slip would take the other's money along: refused ─────
  const refused = await call(page, `/api/v1/app/patient-treatments/${first.id}`, { method: "DELETE" });
  expect(refused.status).toBe(403);
  expect((refused.body.error as { code?: string } | undefined)?.code).toBe("BlueDental:Treatment:0070");
  const still = await call(page, `/api/v1/app/patient-treatments/${first.id}`);
  expect(still.status).toBe(200);
});

/**
 * R-1389 (BA 2026-12-18): one slip per line in the cell, but never more than
 * three lines — a receipt paying four slips shows two and "+2 phiếu", which
 * opens the other two, still links to their Thanh toán tab.
 */
test("Phiếu thu trả hơn 3 phiếu điều trị: ô Số phiếu điều trị gọn thành +N phiếu", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const { patientId, slip: first } = await openNewSlip(page);
  const others = [];
  for (const tooth of [24, 34, 44]) others.push(await createSlipViaApi(page, patientId, [tooth]));
  const slips = [first, ...others];

  const tab = new URL(page.url());
  tab.pathname = `/patient/${patientId}`;
  tab.searchParams.delete("planTab");
  tab.searchParams.set("tab", "payment-slips");
  await page.goto(tab.toString());
  await page.getByRole("button", { name: "Tạo phiếu thanh toán" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
  for (const slip of slips) await slipItem(dialog, slip.code).click();
  for (const slip of slips) {
    await dialog.getByRole("checkbox", { name: `Chọn tất cả dịch vụ của phiếu ${slip.code}` }).check();
  }
  const saved = page.waitForResponse(
    (res) => res.url().endsWith(PAYMENTS_API) && res.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: CREATE_RECEIPT }).click();
  const response = await saved;
  expect(response.ok(), await response.text()).toBeTruthy();
  const receipt = (await response.json()) as Receipt;
  expect(receipt.code).toMatch(/^TT-\d{6}-\d{6}-\d{4}\.4$/);
  await expectReceiptPage(page, receipt);
  expect((await settleReceipt(page, receipt)).status).toBe(RECEIPT_STATUS.Completed);

  await page.goto(tab.toString());
  const row = page.locator(".ant-table-row", { hasText: receipt.code });
  await expect(row).toHaveCount(1, { timeout: 20_000 });
  const codes = slips.map((slip) => slip.code).sort((l, r) => l.localeCompare(r, undefined, { numeric: true }));
  await expect(row.locator(".receipt-slip-links a")).toHaveText(codes.slice(0, 2));
  const more = row.getByRole("button", { name: "+2 phiếu" });
  await more.click();
  const popover = page.locator(".ant-popover:visible");
  await expect(popover.getByRole("link")).toHaveText(codes.slice(2));

  const last = slips.find((slip) => slip.code === codes[3]);
  await popover.getByRole("link", { name: codes[3] }).click();
  await expect(page).toHaveURL(new RegExp(`/treatment-plan/${last?.id}.*planTab=payment-v2`));
});
