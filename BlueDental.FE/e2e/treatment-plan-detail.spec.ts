import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { assertRealApiTraffic, BRANCH2_USER, login } from "./fixtures/auth";
import { addExtraService } from "./fixtures/extraService";
import {
  createSlipViaApi,
  expectReceiptPage,
  issueReceipt,
  saveAndSettle,
  saveReceipt,
} from "./fixtures/ledgerReceipt";

/**
 * Feature: Chi tiết kế hoạch điều trị (F-38), /patient/:id/treatment-plan/:planId.
 *
 * The slip code in the plan tab opens the page. It carries the reference's
 * three-step breadcrumb, the four pill tabs (Chi tiết, Thanh toán, Hoàn tiền,
 * Dư nợ — kept in `?planTab=`), the five money figures (money tabs only), the 15-column service
 * table with its status menu and eye dialog, the receipts filed against the
 * slip with "Tạo Phiếu Thanh Toán" / "In hóa đơn tổng", the refunds with
 * "Hoàn Tiền", and the lines the held balance covered. Under 640px every table
 * folds into grouped cards.
 *
 * Real stack only: real login, real ASP.NET Core API, real PostgreSQL. The
 * tests run in order: the first one makes a fresh slip so the money flows
 * below start from a line nobody has paid, and the isolation check at the end
 * has something to refuse.
 */

const PLANS_API = "/api/v1/app/patient-treatments";
const PAYMENTS_API = "/api/v1/app/patient-payments";
const CODE = /^DT\d+$/;
const MONEY = /\d đ$/;
const PAGER_TOTAL = /^Hiển thị \d+–\d+ trên \d+ .+$/;
const DETAIL_URL = /\/patient\/[0-9a-f-]{36}\/treatment-plan\/[0-9a-f-]{36}/;

let patientUrl = "";
let detailUrl = "";
let planCode = "";
let paidAmount = 0;
let paymentCode = "";
let refundCode = "";

async function freshPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

function money(text: string): number {
  return Number(text.replace(/[^\d]/g, ""));
}

async function statValue(page: Page, label: string): Promise<number> {
  const stat = page.locator(".pdt-stat", { has: page.locator("dt", { hasText: label }) });
  return money(await stat.locator("dd").innerText());
}

function openDropdown(page: Page, panel = ".ant-select-dropdown:not(.tp-service-dropdown)") {
  return page.locator(`${panel}:not(.ant-select-dropdown-hidden)`).last();
}

async function pickFirstOption(page: Page, combobox: Locator) {
  await combobox.click();
  const option = openDropdown(page).locator(".ant-select-item-option").first();
  await expect(option).toBeVisible();
  await option.click();
}

/**
 * The service options other than one already on the slip. Matched on the name
 * span alone: the option prints its price beside it, so the whole option never
 * reads as the bare name and an exclusion on it excludes nothing.
 */
function otherServiceOptions(page: Page, name: string): Locator {
  const exact = new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  return openDropdown(page, ".tp-service-dropdown")
    .locator(".ant-select-item-option:has(.tp-opt-service)")
    .filter({ hasNot: page.locator(".tp-opt-name", { hasText: exact }) });
}

/** Makes a slip with one line on the first patient and returns its code. */
async function createSlip(page: Page, teeth: number[] = [14]): Promise<string> {
  await page.goto("/patient");
  await assertRealApiTraffic(page, "/api/v1/app/patients");
  const firstName = page.locator("tr.ant-table-row .bd-patient-name").first();
  await expect(firstName).toBeVisible();
  await firstName.click();
  await expect(page).toHaveURL(/\/patient\/[0-9a-f-]{36}/);
  patientUrl = page.url().split("?")[0];

  // The patient tab has no "Tạo kế hoạch mới" any more (owner 2026-10-15):
  // the slip is opened through the real API, then read back through the UI.
  const patientId = /\/patient\/([0-9a-f-]{36})/.exec(patientUrl)![1];
  const slip = await createSlipViaApi(page, patientId, teeth);
  expect(slip.code).toMatch(CODE);

  const listed = page.waitForResponse(
    (res) => res.url().includes(PLANS_API) && res.request().method() === "GET",
  );
  await page.getByRole("link", { name: "Kế hoạch điều trị" }).click();
  expect((await listed).ok()).toBeTruthy();
  // Newest first, so the new code lands on page one whatever the page count is.
  await expect(page.locator(".tp-table .tp-code", { hasText: new RegExp(`^${slip.code}$`) })).toBeVisible({
    timeout: 15_000,
  });
  return slip.code;
}

async function openDetail(page: Page, tab?: string) {
  const slip = page.waitForResponse(
    (res) => res.url().includes(`${PLANS_API}/`) && res.request().method() === "GET",
  );
  await page.goto(tab ? `${detailUrl}?planTab=${tab}` : detailUrl);
  expect((await slip).ok()).toBeTruthy();
  await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
}

function tab(page: Page, name: string) {
  return page.getByRole("tab", { name, exact: true });
}

/**
 * Raises one Đặt mới labo order on the slip's first service line, the way the
 * plan row's "Tạo phiếu Labo" posts it — with the cookie the login left, no
 * interception. The supplier is created only when the branch has none.
 */
async function raiseLaboOrderOnFirstLine(page: Page, slipUrl: string): Promise<string> {
  const planId = slipUrl.match(/treatment-plan\/([0-9a-f-]{36})/)![1];
  return page.evaluate(
    async ({ planId, plans }) => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.substring("XSRF-TOKEN=".length);
      const plan = (await (
        await fetch(`${plans}/${planId}`, { credentials: "include" })
      ).json()) as { patientId: string; branchId: string; services: { id: string }[] };
      const headers = {
        "content-type": "application/json",
        "X-Clinic-Branch-Id": plan.branchId,
        ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
      };
      const post = async (url: string, body: unknown) => {
        const res = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`${url} → ${res.status} ${await res.text()}`);
        return (await res.json()) as { id: string; name: string; orderCode: string };
      };
      const suppliers = (await (
        await fetch(
          `/api/v1/app/labo-suppliers?ClinicBranchId=${plan.branchId}&IsActive=true&MaxResultCount=1`,
          { credentials: "include", headers },
        )
      ).json()) as { items: { name: string }[] };
      const supplierName =
        suppliers.items[0]?.name ??
        (
          await post("/api/v1/app/labo-suppliers", {
            name: `Labo e2e ${Date.now()}`,
            email: `labo-${Date.now()}@example.com`,
            clinicBranchId: plan.branchId,
          })
        ).name;
      const order = await post("/api/v1/app/labo-orders", {
        patientId: plan.patientId,
        branchId: plan.branchId,
        labProviderName: supplierName,
        kind: 1,
        quantity: 1,
        toothNumbers: "14",
        workDescription: "Phiếu Labo chặn chuyển đổi (kiểm thử)",
        sentAt: new Date().toISOString(),
        treatmentServiceId: plan.services[0].id,
      });
      return order.orderCode;
    },
    { planId, plans: PLANS_API },
  );
}

test.describe.configure({ mode: "serial" });

test.describe("Chi tiết kế hoạch điều trị", () => {
  test("the slip code opens the detail page with breadcrumb, tabs, stats and the service table", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);

    const slip = page.waitForResponse(
      (res) => res.url().includes(`${PLANS_API}/`) && res.request().method() === "GET",
    );
    const warrantyOverview = page.waitForResponse(
      (res) => res.url().includes("/warranty-overview") && res.request().method() === "GET",
    );
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    expect((await slip).ok()).toBeTruthy();
    detailUrl = page.url().split("?")[0];
    expect(detailUrl.startsWith(patientUrl)).toBeTruthy();

    // Breadcrumb: [code] - name › Kế hoạch điều trị › slip code.
    const crumbs = page.locator(".pdt-crumbs .pdt-crumb");
    await expect(crumbs).toHaveCount(3);
    await expect(crumbs.first()).toHaveText(/^\[.+\] - .+$/);
    await expect(crumbs.nth(1)).toHaveText("Kế hoạch điều trị");
    await expect(crumbs.last()).toHaveText(planCode);

    // The tabs sit at the right end of the breadcrumb row (R-1369), no white
    // strip of their own; toolbar and table sit on the page ground below,
    // the table in its own card, no wrapping card.
    const tabrow = page.locator(".pdt-header .pdt-header-aside");
    await expect(tabrow.getByRole("tablist")).toBeVisible();
    await expect(page.locator(".pdt-tabrow")).toHaveCount(0);
    const crumbBox = await page.locator(".pdt-crumbs").boundingBox();
    const tabBox = await tabrow.getByRole("tablist").boundingBox();
    expect(crumbBox && tabBox && tabBox.x > crumbBox.x + crumbBox.width).toBe(true);
    const body = page.locator(".pdt-body");
    // The only tablist in the body is Chi tiết phiếu's own (R-957).
    await expect(body.locator(".bd-tabbar")).toHaveCount(0);
    await expect(body.locator(".pdt-toolbar")).toBeVisible();
    await expect(body.locator(".tp-table")).toBeVisible();
    expect(await body.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(await body.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px");

    // Five pill tabs, "Chi tiết" selected, and the five money figures. Bảo hành
    // (P3110) carries its count: nothing finished yet on a new slip → 0.
    await expect(tabrow.getByRole("tab")).toHaveText([
      "Chi tiết điều trị",
      "Thanh toán",
      "Hoàn tiền",
      "Dư nợ",
      "Bảo hành0",
    ]);
    await expect(tab(page, "Chi tiết điều trị")).toHaveAttribute("aria-selected", "true");
    // The money figures belong to the money tabs only (owner 2026-10-15).
    await expect(page.locator(".pdt-stat")).toHaveCount(0);
    await tab(page, "Thanh toán").click();
    const labels = page.locator(".pdt-stat dt");
    // P0111_02 (R-1104): Tạm ứng and Dư nợ left, Khuyến mãi came in.
    await expect(labels).toHaveText([
      "Doanh thu dự kiến",
      "Đã thanh toán",
      "Khuyến mãi",
      "Công nợ",
      "Đã hoàn",
    ]);
    for (const value of await page.locator(".pdt-stat dd").allInnerTexts())
      expect(value.trim()).toMatch(MONEY);
    expect(await statValue(page, "Doanh thu dự kiến")).toBeGreaterThan(0);
    expect(await statValue(page, "Đã thanh toán")).toBe(0);
    await tab(page, "Chi tiết điều trị").click();
    await expect(page.locator(".pdt-stat")).toHaveCount(0);

    // The toolbar and the BA's nine-column table with one line (2026-10-15):
    // no grip, Chẩn đoán after Bác sĩ điều trị, the status in its own column.
    // "Thêm dịch vụ phát sinh" took the inline picker's place, in the primary
    // colour, and the toolbar's "Thêm công đoạn" is gone (owner 2026-10-15).
    const toolbar = page.locator(".pdt-toolbar");
    const addExtra = toolbar.getByRole("button", { name: "Thêm dịch vụ phát sinh" });
    await expect(addExtra).toBeVisible();
    await expect(addExtra).toHaveClass(/tp-btn--primary/);
    await expect(toolbar.getByRole("combobox", { name: /Thêm dịch vụ mới/ })).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: "Thêm công đoạn" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tạo Đơn Thuốc" })).toBeVisible();
    await expect(page.getByRole("button", { name: "In Hóa Đơn" })).toBeVisible();
    // R-1318 (BA 2026-11-25): Phiếu Labo (F-85) and Bảo hành (F-86) only when a
    // line on the slip fills them. The fresh line has no Labo order, so no Phiếu
    // Labo; Bảo hành follows the service's warranty days as the server reads them.
    const overview = (await (await warrantyOverview).json()) as { rows: { dental: number; labo: number }[] };
    const hasWarranty = overview.rows.some((row) => row.dental !== 0 || row.labo !== 0);
    const headers = await page.locator(".pdt-table thead th").allInnerTexts();
    expect(headers.map((h) => h.trim())).toEqual([
      "Dịch vụ",
      "Bác sĩ điều trị",
      "Chẩn đoán",
      "Răng",
      "Trạng thái",
      ...(hasWarranty ? ["Bảo hành"] : []),
      "Đơn giá",
      "Giảm giá",
      "Thành tiền",
      "Thao tác",
    ]);
    const rows = page.locator(".pdt-table tbody tr.ant-table-row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator(".pdt-status")).toHaveText("Đã tạo");
    await expect(page.locator(".ant-pagination-total-text")).toHaveText(PAGER_TOTAL);

    // The eye opens the read-only detail dialog for that line.
    await rows.first().getByRole("button", { name: "Xem chi tiết" }).click();
    const detail = page.getByRole("dialog", { name: "Chi tiết dịch vụ" });
    await expect(detail).toBeVisible();
    await expect(detail.locator(".pdt-detail-section h3")).toHaveText([
      "Chi tiết kế hoạch",
      "Thông tin khách hàng",
      "Thông tin nhân viên",
      "Thông tin thanh toán",
    ]);
    await detail.getByRole("button", { name: "Đóng", exact: true }).last().click();
    await expect(detail).toBeHidden();

    // The printer icon opens the slip's "Chi tiết phiếu" — a dialog, not a
    // download — with the clinic, the customer, the line and the money; what
    // "In Phiếu" sends to the printer is the hidden "Phiếu điều trị" sheet.
    let downloaded = false;
    page.once("download", () => {
      downloaded = true;
    });
    await page.getByRole("button", { name: "In phiếu điều trị" }).click();
    const slipDialog = page.getByRole("dialog", { name: "Chi tiết phiếu" });
    await expect(slipDialog).toBeVisible();
    await expect(slipDialog.locator(".pdt-receipt-section h3")).toHaveText([
      "Thông tin chi nhánh",
      "Thông tin khách hàng",
      "Chi tiết dịch vụ",
      "Tổng thanh toán dịch vụ",
    ]);
    await expect(
      slipDialog.locator(".pdt-receipt-fact", { hasText: "Phòng khám" }),
    ).not.toContainText("—");
    await expect(slipDialog.locator(".pdt-receipt-fact", { hasText: "Mã KH" })).toContainText(/\w/);
    await expect(slipDialog.locator(".pdt-receipt-table tbody tr.ant-table-row")).toHaveCount(1);
    await expect(slipDialog.locator(".pdt-receipt-totals dt")).toHaveText([
      "Tổng phí",
      "Đã trả trước đó",
      "Tổng còn nợ",
    ]);
    await expect(slipDialog.getByRole("button", { name: "In Phiếu" })).toBeVisible();
    const sheet = slipDialog.locator(".pdt-sheet");
    await expect(sheet).toHaveCount(1);
    await expect(sheet).toBeHidden();
    await expect(sheet.locator(".pdt-slip-sheet-title h2")).toHaveText("Phiếu điều trị");
    await expect(sheet.locator(".pdt-slip-sheet-table tbody tr")).toHaveCount(1);
    await expect(sheet.locator(".pdt-slip-sheet-signs > div")).toContainText([
      "Người lập phiếu",
      "Khách hàng",
    ]);
    expect(downloaded).toBe(false);
    await slipDialog.getByRole("button", { name: "Đóng", exact: true }).last().click();
    await expect(slipDialog).toBeHidden();
  });

  test("Thanh toán collects money against the slip and shows the receipt", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    await openDetail(page);

    await tab(page, "Thanh toán").click();
    await expect(page).toHaveURL(/planTab=payment-v2/);
    await expect(tab(page, "Thanh toán")).toHaveAttribute("aria-selected", "true");
    // "In hóa đơn tổng" is hidden for now (owner 2026-10-12, SHOW_TOTAL_INVOICE in PlanPaymentsTab).
    await expect(page.getByRole("button", { name: "In hóa đơn tổng" })).toHaveCount(0);
    await expect(
      page.locator(".pdt-table thead th").filter({ hasText: /^Mã thanh toán$/ }),
    ).toBeVisible();
    await expect(page.locator(".pdt-table")).toContainText("Không có dữ liệu");

    await page.getByRole("button", { name: "Tạo Phiếu Thanh Toán" }).click();
    const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
    await expect(dialog).toBeVisible();
    const line = dialog.locator(".pd-newpay-lines > li").first();
    await line.locator("input[type=checkbox]").check();
    const due = money(await line.locator(".pd-newpay-due").innerText());
    expect(due).toBeGreaterThan(0);
    // Leave part of the line unpaid so the refund below stays inside what it may take.
    paidAmount = Math.max(1, Math.floor(due / 2));

    await dialog.locator(".pd-newpay-amount").fill(String(paidAmount));
    // "Tạo phiếu thanh toán" writes it "Chưa thanh toán" (P2610): listed, but no money moved yet.
    const written = await saveReceipt(page, dialog);

    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await expect(row).toBeVisible();
    paymentCode = (await row.locator("td").first().innerText()).trim();
    expect(paymentCode).toBe(written.code);
    await expect(row.locator(".tp-pill")).toHaveText("Chưa thanh toán");
    await expect.poll(() => statValue(page, "Đã thanh toán")).toBe(0);

    // Exported: "Đã thanh toán" at once (R-1367), the head figures move, and
    // it can never be edited, cancelled here or confirmed (no ✓).
    await issueReceipt(page, written);
    await page.reload();
    await tab(page, "Thanh toán").click();
    await expect(row.locator(".tp-pill")).toHaveText("Đã thanh toán");
    await expect.poll(() => statValue(page, "Đã thanh toán")).toBe(paidAmount);
    await expect(row.getByRole("button", { name: `Chỉnh sửa phiếu ${paymentCode}` })).toHaveCount(0);
    await expect(row.getByRole("button", { name: `Huỷ phiếu ${paymentCode}` })).toHaveCount(0);
    await expect(row.getByRole("button", { name: `Xác nhận thanh toán phiếu ${paymentCode}` })).toHaveCount(0);

    // 👁 opens it on Tài chính → Phiếu thu (P2610): the PHIẾU THU sheet with
    // its one line and the sum in words, every step done, and "In phiếu thu".
    await row.getByRole("button", { name: `Xem phiếu ${paymentCode}` }).click();
    await expectReceiptPage(page, written);
    await expect(page.locator(".rcpt-pill")).toHaveText("Đã thanh toán");
    await expect(page.locator(".rcpt-sheet-title")).toHaveText("PHIẾU THU");
    await expect(page.locator(".rcpt-sheet-clinic")).not.toBeEmpty();
    await expect(page.locator(".rcpt-lines tbody tr")).toHaveCount(1);
    await expect(page.locator(".rcpt-sheet")).toContainText(/[A-ZĐ][a-zăâđêôơưáàảãạ].* đồng/);
    await expect(page.locator(".rcpt-sign-role")).toHaveText(["Người nộp tiền", "Kế toán / Người lập phiếu"]);
    await expect(page.locator(".rcpt-track-card .step-track-item--done")).toHaveCount(6);
    // A paid receipt shows the exported panel (R-1052), whose print button is "In phiếu".
    await expect(page.getByRole("button", { name: "In phiếu", exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/planTab=payment-v2/);
  });

  test("Hoàn tiền files a refund on a paid line and lists it", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    await openDetail(page, "refund");
    await expect(tab(page, "Hoàn tiền")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".pdt-table")).toContainText("Không có dữ liệu");

    await page.getByRole("button", { name: "Hoàn Tiền" }).click();
    const dialog = page.getByRole("dialog", { name: "Hoàn tiền" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("combobox", { name: "Loại" })).toBeVisible();
    const method = dialog.getByRole("combobox", { name: "Hình thức" });
    await expect(method).toBeVisible();
    await method.click();
    const options = page.locator(".ant-select-dropdown:visible .ant-select-item-option");
    await expect(options).toHaveText(["Tiền mặt", "Chuyển khoản", "Quẹt thẻ"]);
    await options.nth(1).click();
    // The channel is a label only: no account picker follows a bank refund.
    await expect(dialog.getByRole("combobox", { name: /Tài khoản/ })).toHaveCount(0);
    const lines = dialog.locator(".pdt-refund-table tbody tr");
    await expect(lines).toHaveCount(1);
    expect(money(await lines.first().locator("td").nth(2).innerText())).toBe(paidAmount);

    // Over what was paid is refused before anything is sent.
    const input = dialog.getByRole("textbox", { name: /^Số tiền hoàn / });
    await input.fill(String(paidAmount + 1));
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(
      page.getByText("Số tiền hoàn không được vượt quá số tiền đã thanh toán"),
    ).toBeVisible();

    const refund = Math.max(1, Math.floor(paidAmount / 2));
    const filed = page.waitForResponse(
      (res) => res.url().includes(PAYMENTS_API) && res.request().method() === "POST",
    );
    await input.fill(String(refund));
    await expect
      .poll(async () => money(await dialog.locator(".pdt-refund-total strong").innerText()))
      .toBe(refund);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await filed).ok()).toBeTruthy();
    await expect(page.getByText("Đã tạo phiếu hoàn tiền")).toBeVisible();
    await expect(dialog).toBeHidden();

    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await expect(row).toBeVisible();
    refundCode = (await row.locator("td").first().innerText()).trim();
    expect(refundCode.length).toBeGreaterThan(0);
    expect(money(await row.locator("td").nth(3).innerText())).toBe(refund);
    await expect.poll(() => statValue(page, "Đã hoàn")).toBe(refund);
  });

  test("a reload keeps the tab, Dư nợ answers, and the status menu completes the line", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    await openDetail(page, "refund");
    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    await expect(tab(page, "Hoàn tiền")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".pdt-table tbody tr.ant-table-row").first()).toContainText(
      refundCode,
    );

    await tab(page, "Thanh toán").click();
    await expect(page.locator(".pdt-table tbody tr.ant-table-row").first()).toContainText(
      paymentCode,
    );

    // Nothing on this slip was settled from the held balance.
    await tab(page, "Dư nợ").click();
    await expect(page).toHaveURL(/planTab=debt/);
    await expect(page.locator(".pdt-table thead th").filter({ hasText: /^Dư nợ$/ })).toBeVisible();
    await expect(page.locator(".pdt-table")).toContainText("Không có dữ liệu");

    await tab(page, "Chi tiết điều trị").click();
    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await row.locator(".pdt-status-trigger").click();
    const done = page.waitForResponse(
      (res) => res.url().includes("/complete") && res.request().method() === "POST",
    );
    await page.getByRole("menuitem", { name: "Hoàn thành" }).click();
    expect((await done).ok()).toBeTruthy();
    await expect(page.getByText("Đã hoàn thành dịch vụ")).toBeVisible();
    await expect(row.locator(".pdt-status")).toHaveText("Hoàn thành");
    await page.reload();
    await expect(
      page.locator(".pdt-table tbody tr.ant-table-row").first().locator(".pdt-status"),
    ).toHaveText("Hoàn thành");

    // The back arrow returns to the plan tab of the record.
    await page.getByRole("button", { name: "Quay lại" }).click();
    await expect(page).toHaveURL(/tab=treatment-plan/);
    await expect(page.locator(".tp-table .tp-code", { hasText: planCode })).toBeVisible();
  });

  test("under 640px every tab folds into cards with the shared pager", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await login(page);
    await openDetail(page);

    await expect(page.locator(".pdt-table")).toHaveCount(0);
    const cards = page.locator(".bd-rc-card");
    await expect(cards).toHaveCount(1);
    await expect(cards.first().locator(".bd-rc-title")).toHaveText("1");
    await expect(page.locator(".tp-card-pager .ant-pagination-total-text")).toHaveText(PAGER_TOTAL);
    await expect(page.locator(".pdt-stat")).toHaveCount(0);

    await tab(page, "Thanh toán").click();
    await expect(page.locator(".pdt-stat")).toHaveCount(5);
    await expect(page.locator(".bd-rc-card", { hasText: paymentCode })).toBeVisible();
    await tab(page, "Hoàn tiền").click();
    await expect(page.locator(".bd-rc-card", { hasText: refundCode })).toBeVisible();

    // The refund dialog folds its service table the same way: numbered head,
    // "Đã hoàn" and the amount box behind "Xem thêm", the box the card's width.
    await page.getByRole("button", { name: "Hoàn Tiền" }).click();
    const dialog = page.locator(".pdt-refund-dialog");
    await expect(dialog.locator(".pdt-refund-table")).toHaveCount(0);
    const lineCard = dialog.locator(".bd-rc-card").first();
    await expect(lineCard.locator(".bd-rc-title")).toHaveText("1");
    await expect(dialog.locator(".tp-card-pager .ant-pagination-total-text")).toHaveText(
      PAGER_TOTAL,
    );
    // Polled, not read once: the dialog opens with antd's zoom, which scales
    // every box down for the first frames, and a single read lands inside it
    // and reports a box a fifth of its settled height.
    const note = dialog.getByRole("textbox", { name: "Nội dung" });
    await expect
      .poll(async () => (await note.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(120);
    await lineCard.getByRole("button", { name: "Xem thêm" }).click();
    const amountBox = lineCard.getByRole("textbox", { name: /^Số tiền hoàn / });
    await expect(amountBox).toBeVisible();
    const boxWidth = (await amountBox.boundingBox())?.width ?? 0;
    const bodyWidth = (await lineCard.locator(".bd-rc-body").boundingBox())?.width ?? 0;
    expect(boxWidth).toBeGreaterThanOrEqual(bodyWidth - 32);
  });

  test("another branch is refused the slip", async ({ browser }) => {
    const page = await freshPage(browser);
    await login(page, BRANCH2_USER);

    const planId = detailUrl.split("/").pop() ?? "";
    const refused = await page.evaluate(async (url) => {
      const res = await fetch(url, { headers: { accept: "application/json" } });
      return res.status;
    }, `${PLANS_API}/${planId}`);
    expect([403, 404]).toContain(refused);

    await page.goto(detailUrl);
    await expect(page.getByText("Không tìm thấy kế hoạch điều trị")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("Unexpected Application Error");
    await page.close();
  });

  test("Thêm dịch vụ phát sinh adds a line to this slip, and picking a row narrows Chi tiết phiếu to it", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];

    // A second line through "Thêm dịch vụ phát sinh" — on another service, or
    // the two rows read the same and the drag below cannot tell whether they
    // swapped. The modal writes it onto this slip: the URL and the code stay.
    const firstName = await page
      .locator(".pdt-table tbody tr.ant-table-row .pdt-service-name")
      .first()
      .innerText();
    const { response, name: secondName } = await addExtraService(page, { except: firstName, teeth: [15] });
    expect(new URL(response.url()).pathname).toBe(`${PLANS_API}/${slipUrl.split("/").pop()}/services`);
    await expect(page.getByText("Đã thêm dịch vụ")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`^${slipUrl}`));
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    const addedRow = page.locator(".pdt-table tbody tr.ant-table-row", {
      has: page.locator(".pdt-service-name", { hasText: secondName }),
    });
    await expect(addedRow.locator(".pdt-status")).toHaveText("Đã tạo");
    await expect(addedRow).toContainText("15");

    const rows = page.locator(".pdt-table tbody tr.ant-table-row");
    await expect(rows).toHaveCount(2);
    // No drag grip any more (BA 2026-10-15): the order is the slip's.
    await expect(page.locator(".pdt-table .pdt-grip")).toHaveCount(0);

    // Chi tiết phiếu sits under the table (R-957), folded: its tabs and the
    // history, no tab picked and no cards (R-1369).
    const panel = page.getByRole("region", { name: "Chi tiết phiếu" });
    const cards = panel.locator(".pd-stage-picks button");
    const tabs = panel.getByRole("tab");
    await expect(panel).toBeVisible();
    await expect(panel.locator(".pd-stage-card--folded")).toHaveCount(1);
    await expect(tabs.first()).toBeVisible();
    await expect(panel.locator('[role="tab"][aria-selected="true"]')).toHaveCount(0);
    await expect(cards).toHaveCount(0);

    // A tab lays it out on that tab, every line's card on show and no form
    // until one is picked; the same tab again folds it back.
    await tabs.first().click();
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(cards).toHaveCount(2);
    await expect(panel.locator(".pd-stage-form")).toHaveCount(0);
    await tabs.first().click();
    await expect(panel.locator(".pd-stage-card--folded")).toHaveCount(1);
    await expect(cards).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Chi tiết phiếu" })).toHaveCount(0);

    // Picking a row narrows the cards to that line and opens its form.
    const addedId = await addedRow.getAttribute("data-row-key");
    await addedRow.locator(".pdt-service-name").click();
    await expect(addedRow).toHaveAttribute("aria-selected", "true");
    await expect(addedRow).toHaveClass(/pdt-row--picked/);
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("data-line-id", addedId!);
    await expect(cards.first()).toContainText(secondName);
    await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
    await expect(panel.locator(`.pd-stage-form[data-item-id="${addedId}"]`)).toBeVisible();

    // The status pill and the eye act on the row without picking it.
    const other = rows.filter({ hasNot: page.locator(".pdt-service-name", { hasText: secondName }) });
    await other.getByRole("button", { name: "Xem chi tiết" }).click();
    const view = page.getByRole("dialog", { name: "Chi tiết dịch vụ" });
    await expect(view).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(view).toBeHidden();
    await expect(addedRow).toHaveAttribute("aria-selected", "true");
    await expect(other).toHaveAttribute("aria-selected", "false");

    // Picking it again shows every line once more — from the keyboard too.
    await addedRow.focus();
    await page.keyboard.press("Enter");
    await expect(addedRow).toHaveAttribute("aria-selected", "false");
    await expect(cards).toHaveCount(2);
    await expect(panel.locator(".pd-stage-form")).toHaveCount(0);
  });

  test("Chuyển đổi closes a line and writes the service that replaces it", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];

    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    const oldName = await row.locator(".pdt-service-name").innerText();
    await row.locator(".pdt-status-trigger").click();
    await page.getByRole("menuitem", { name: "Chuyển đổi" }).click();

    const dialog = page.getByRole("dialog", { name: "Chuyển đổi dịch vụ" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".cvt-head")).toHaveText([
      "Dịch vụ hiện tại",
      "Thông tin thanh toán hiện tại",
      "Dịch vụ mới",
      "Thông tin thanh toán",
    ]);
    // "Thay thế" is the conversion the dialog opens on, its label centred in
    // the card rather than sitting on the baseline.
    await expect(dialog.getByRole("radio", { name: "Thay thế" })).toBeChecked();
    const offCentre = await dialog
      .locator(".cvt-kind .ant-radio-wrapper")
      .first()
      .evaluate((el) => {
        const label = el.querySelector("span:last-child")!;
        const card = el.getBoundingClientRect();
        const text = label.getBoundingClientRect();
        return Math.abs(text.top + text.height / 2 - (card.top + card.height / 2));
      });
    expect(offCentre).toBeLessThanOrEqual(1);

    // The dialog carries all of its content: it has no scroller of its own.
    const body = dialog.locator(".ant-modal-body");
    expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);

    // Nothing saves until the dialog has a service, a note and its two staff.
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(dialog.locator(".cvt-error").first()).toBeVisible();
    await expect(dialog).toBeVisible();

    // Another service than the old one, or the two rows below read the same.
    await dialog.getByRole("combobox", { name: /Thêm dịch vụ mới/ }).click();
    const service = otherServiceOptions(page, oldName).first();
    await expect(service).toBeVisible();
    await service.click();
    await dialog.getByRole("textbox", { name: /Ghi chú/ }).fill("Chuyển đổi trong kiểm thử");
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Bác sĩ chẩn đoán 1" }));
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Nhân sự tư vấn 1" }));

    const converted = page.waitForResponse(
      (res) => res.url().includes("/convert") && res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await converted).ok()).toBeTruthy();
    await expect(page.getByText("Đã chuyển đổi dịch vụ")).toBeVisible();
    await expect(dialog).toBeHidden();

    const rows = page.locator(".pdt-table tbody tr.ant-table-row");
    await expect.poll(async () => rows.count()).toBe(2);
    // Newest first, so the line that replaces it reads above the closed one.
    const closed = rows.filter({ hasText: oldName }).first();
    await expect(closed.locator(".pdt-status")).toHaveText("Chuyển đổi");
    // A closed line offers no "Đổi trạng thái" any more.
    await expect(closed.locator(".pdt-status-trigger")).toHaveCount(0);
    await expect(rows.locator(".pdt-status")).toHaveText(["Đã tạo", "Chuyển đổi"]);
    // The table carries no Ghi chú column (BA's nine, R-957): the note is
    // read on the new line's eye.
    await rows.first().getByRole("button", { name: "Xem chi tiết" }).click();
    const view = page.getByRole("dialog", { name: "Chi tiết dịch vụ" });
    await expect(view).toContainText("Chuyển đổi trong kiểm thử");
    await page.keyboard.press("Escape");
    await expect(view).toBeHidden();

    await page.goto(slipUrl);
    await expect(page.locator(".pdt-table tbody tr.ant-table-row")).toHaveCount(2);
    await expect(page.locator(".pdt-table")).toContainText("Chuyển đổi");
  });

  /**
   * The reference's statusClinic (staging, 2026-09-24): while a Labo slip of
   * the line is still with the labo, the Chuyển đổi dialog carries a block at
   * the foot of its left column and Lưu is disabled; Hủy phiếu Labo asks for
   * confirmation, cancels every open slip and the block goes — no toast.
   */
  test("a line with an open Labo slip must cancel it before it converts", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];
    const orderCode = await raiseLaboOrderOnFirstLine(page, slipUrl);

    // The row read before the order was raised: reload so the slip carries it.
    await page.goto(slipUrl);
    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await row.locator(".pdt-status-trigger").click();
    await page.getByRole("menuitem", { name: "Chuyển đổi" }).click();

    const dialog = page.getByRole("dialog", { name: "Chuyển đổi dịch vụ" });
    await expect(dialog).toBeVisible();
    const block = dialog.locator(".cvt-labo-block");
    await expect(block).toContainText(
      "Dịch vụ đang có phiếu Labo, vui lòng hủy phiếu Labo trước khi thay đổi dịch vụ.",
    );
    await expect(block.locator("strong")).toHaveText(["phiếu Labo", "hủy phiếu Labo"]);
    await expect(dialog.getByRole("button", { name: "Lưu" })).toBeDisabled();

    await block.getByRole("button", { name: "Hủy phiếu Labo" }).click();
    const confirm = page.getByRole("dialog", { name: "Xác nhận hủy phiếu Labo" });
    await expect(confirm).toBeVisible();
    await expect(confirm.locator(".pdt-confirm-text")).toHaveText([
      "Tất cả Phiếu Labo liên quan sẽ chuyển sang trạng thái 'Hủy'",
      "Hành động này không thể hoàn tác.",
    ]);
    // Đóng backs out; nothing changes.
    await confirm.locator(".pdt-confirm-foot").getByRole("button", { name: "Đóng" }).click();
    await expect(confirm).toBeHidden();
    await expect(block).toBeVisible();

    await block.getByRole("button", { name: "Hủy phiếu Labo" }).click();
    const cleared = page.waitForResponse(
      (res) => res.url().includes("/cancel-labo-orders") && res.request().method() === "POST",
    );
    await confirm.getByRole("button", { name: "Xác nhận" }).click();
    expect((await cleared).ok()).toBeTruthy();
    await expect(confirm).toBeHidden();
    await expect(block).toBeHidden();
    await expect(dialog.getByRole("button", { name: "Lưu" })).toBeEnabled();
    await expect(page.locator(".ant-message, [data-sonner-toast]")).toHaveCount(0);

    // Persisted: the patient's Labo tab now files the slip as Đã hủy on both pills.
    await page.goto(`${patientUrl}?tab=labo`);
    const laboRow = page.locator("tr.ant-table-row", { hasText: orderCode }).first();
    await expect(laboRow).toBeVisible();
    await expect(laboRow).toContainText("Đã hủy");
    // And the dialog no longer carries the block once reopened.
    await page.goto(slipUrl);
    await page
      .locator(".pdt-table tbody tr.ant-table-row")
      .first()
      .locator(".pdt-status-trigger")
      .click();
    await page.getByRole("menuitem", { name: "Chuyển đổi" }).click();
    await expect(page.getByRole("dialog", { name: "Chuyển đổi dịch vụ" })).toBeVisible();
    await expect(page.locator(".cvt-labo-block")).toHaveCount(0);
  });

  /**
   * A line whose work is already finished stays where it is.
   *
   * The reference words two separate refusals, read off its published bundle
   * 2026-09-22 — `treatment.validation.convertNotAllowed`
   * ("Dịch vụ đã hoàn thành/huỷ không được phép chuyển đổi.") for a closed
   * line. BlueDental adds the owner's rule beside it: a line that carries a
   * **finished công đoạn** is refused even while its own status is still open,
   * because that work was done and charged against this very service.
   */
  test("a line with a finished công đoạn refuses to be converted, and says why", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    // Two teeth: since 2026-09-24 a công đoạn holds its own teeth, so two
    // separate công đoạn on one line need a tooth each.
    planCode = await createSlip(page, [14, 15]);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);

    /*
     * Two công đoạn, only the first finished. That is the case under test: the
     * line itself is still Đang điều trị — so it keeps its status menu and the
     * dialog can still be opened — while one piece of its work is already done.
     * Finishing the only công đoạn would close the line instead, and a closed
     * line offers no menu at all.
     */
    const planId = page.url().split("?")[0].split("/").pop()!;
    const done = await page.evaluate(async (id) => {
      const branchId = (JSON.parse(localStorage.getItem("bd-current-branch-id") ?? "{}").state?.currentBranchId ?? null)!;
      const headers = { "Content-Type": "application/json", "X-Clinic-Branch-Id": branchId };
      const plan = await (
        await fetch(`/api/v1/app/patient-treatments/${id}`, { credentials: "include", headers })
      ).json();
      const line = plan.services[0];
      const staff = await (
        await fetch("/api/v1/app/staff?MaxResultCount=1&Role=1", { credentials: "include" })
      ).json();
      const add = async (note: string, teeth: unknown[]) => {
        const res = await fetch("/api/v1/app/treatment-stages", {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({
            patientId: plan.patientId,
            clinicBranchId: branchId,
            treatmentId: id,
            treatmentServiceId: line.id,
            serviceId: line.serviceId,
            name: line.serviceName ?? line.code,
            note,
            staffId: staff.items[0].id,
            teeth,
          }),
        });
        return { status: res.status, id: res.ok ? (await res.json()).id : null };
      };
      const first = await add("e2e công đoạn đã xong", line.teeth.slice(0, 1));
      const second = await add("e2e công đoạn còn lại", line.teeth.slice(1));
      const finished = await fetch(`/api/v1/app/treatment-stages/${first.id}/complete`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      return {
        first: first.status,
        second: second.status,
        finished: finished.status,
        lineId: line.id,
      };
    }, planId);
    expect(done.first, "the first công đoạn should have been created").toBe(200);
    expect(done.second, "the second công đoạn should have been created").toBe(200);
    expect(done.finished, "the first công đoạn should have been finished").toBe(200);

    await page.reload();
    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await expect(row).toBeVisible();
    // Still open, so "Đổi trạng thái" is in Thao tác and the dialog can be reached.
    await expect(row.locator(".pdt-status")).toHaveText("Đang điều trị");
    const menu = row.locator(".pdt-status-trigger");
    await expect(menu).toHaveCount(1);

    await menu.click();
    await page.getByRole("menuitem", { name: "Chuyển đổi" }).click();
    const dialog = page.getByRole("dialog", { name: "Chuyển đổi dịch vụ" });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("combobox", { name: /Thêm dịch vụ mới/ }).click();
    const service = openDropdown(page, ".tp-service-dropdown")
      .locator(".ant-select-item-option:has(.tp-opt-service)")
      .nth(1);
    await expect(service).toBeVisible();
    await service.click();
    await dialog.getByRole("textbox", { name: /Ghi chú/ }).fill("e2e thử chuyển đổi");
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Bác sĩ chẩn đoán 1" }));
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Nhân sự tư vấn 1" }));

    const answered = page.waitForResponse(
      (res) => res.url().includes("/convert") && res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await answered).ok(), "the server should refuse this conversion").toBe(false);

    // The reason reaches the screen — not a generic internal error.
    await expect(page.getByText(/công đoạn hoàn thành|đã hoàn thành\/huỷ/)).toBeVisible();
    await expect(page.getByText(/lỗi nội bộ/i)).toHaveCount(0);

    // And nothing was converted: the line is still the only one on the slip.
    await page.reload();
    await expect(page.locator(".pdt-table tbody tr.ant-table-row")).toHaveCount(1);
  });

  test("a conversion carries the money across and refunds what is left over", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];

    // Collect the whole line first, so the conversion has money to move.
    await tab(page, "Thanh toán").click();
    await page.getByRole("button", { name: "Tạo Phiếu Thanh Toán" }).click();
    const payDialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
    const payLine = payDialog.locator(".pd-newpay-lines > li").first();
    await payLine.locator("input[type=checkbox]").check();
    const due = money(await payLine.locator(".pd-newpay-due").innerText());
    expect(due).toBeGreaterThan(1);
    await payDialog.locator(".pd-newpay-amount").fill(String(due));
    await saveAndSettle(page, payDialog);
    await expect.poll(() => statValue(page, "Đã thanh toán")).toBe(due);

    // What each line has collected, read from the slip itself — the table
    // carries no Tạm ứng column any more (BA's nine, R-957).
    const planId = slipUrl.split("/").pop() ?? "";
    const paidOnLines = () =>
      page.evaluate(
        async ({ planId, plans }) => {
          const res = await fetch(`${plans}/${planId}`, { credentials: "include" });
          const plan = (await res.json()) as { services: { paidAmount: number }[] };
          return plan.services.map((line) => line.paidAmount);
        },
        { planId, plans: PLANS_API },
      );

    // Convert it, charging 1 đ, so almost everything collected is left over.
    await tab(page, "Chi tiết điều trị").click();
    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await expect.poll(paidOnLines).toEqual([due]);
    await row.locator(".pdt-status-trigger").click();
    await page.getByRole("menuitem", { name: "Chuyển đổi" }).click();
    const dialog = page.getByRole("dialog", { name: "Chuyển đổi dịch vụ" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".cvt-col").first()).toContainText("Đã thanh toán");

    // "Dịch vụ cũ" re-issues the same service at the price it was sold for, so
    // the new total is known here without depending on what the catalog holds.
    await dialog.getByRole("radio", { name: "Dịch vụ cũ" }).check();
    await expect(dialog.getByRole("combobox", { name: /Thêm dịch vụ mới/ })).toHaveCount(0);
    await expect
      .poll(async () =>
        money(await dialog.locator(".cvt-col").last().locator(".cvt-fact").first().innerText()),
      )
      .toBe(due);

    // Typed rather than filled: the currency field only takes what a real
    // keystroke produces (react-number-format ignores a programmatic set).
    await dialog.getByRole("textbox", { name: "Thanh toán" }).pressSequentially("1");
    await dialog.getByRole("textbox", { name: /Ghi chú/ }).fill("Chuyển đổi rẻ hơn trong kiểm thử");
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Bác sĩ chẩn đoán 1" }));
    await pickFirstOption(page, dialog.getByRole("combobox", { name: "Nhân sự tư vấn 1" }));

    // Now that the new service costs less than what was collected, the dialog
    // asks what to do with the difference and prints it.
    await expect(dialog.getByText("Xử lý chênh lệch")).toBeVisible();
    const refundRow = dialog.locator(".cvt-fact", { hasText: "Hoàn trả chênh lệch" });
    await expect.poll(async () => money(await refundRow.innerText())).toBe(due - 1);
    await dialog.getByRole("radio", { name: "Hoàn tiền" }).check();

    const converted = page.waitForResponse(
      (res) => res.url().includes("/convert") && res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await converted).ok()).toBeTruthy();
    await expect(dialog).toBeHidden();

    // 1 đ followed the patient onto the new line; the rest came back as a refund.
    const rows = page.locator(".pdt-table tbody tr.ant-table-row");
    await expect.poll(async () => rows.count()).toBe(2);
    await expect.poll(paidOnLines).toContain(1);
    await tab(page, "Hoàn tiền").click();
    await expect.poll(() => statValue(page, "Đã hoàn")).toBe(due - 1);
    await expect(page.locator(".pdt-table tbody tr.ant-table-row")).toHaveCount(1);
    await expect(page.locator(".pdt-table")).toContainText(
      "Hoàn trả chênh lệch chuyển đổi dịch vụ",
    );

    await page.goto(`${slipUrl}?planTab=refund`);
    await expect(page.locator(".pdt-table tbody tr.ant-table-row")).toHaveCount(1);
  });

  /**
   * BA item 23 (R-585): a slip with a voucher was collected at its pre-voucher
   * price — the line's Còn nợ ignored the slip-level discount, so the dialog
   * prefilled Tổng phiếu, the server accepted it, and Còn lại went negative.
   *
   * The discount is put on through the real discount endpoint, which is where a
   * voucher lands too (both feed the same slip-level figure). The dialog must
   * offer the after-discount amount, refuse the pre-discount one on both sides,
   * and the slip must close at 0 đ owed once that amount is collected.
   */
  test("a discounted slip is collected at its after-discount price, never the gross one", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];
    const planId = slipUrl.split("/").pop() ?? "";

    // 10% off the slip, rounded to a whole đồng, through the real API.
    const figures = await page.evaluate(
      async ({ planId, plans }) => {
        const xsrf = document.cookie
          .split("; ")
          .find((c) => c.startsWith("XSRF-TOKEN="))
          ?.substring("XSRF-TOKEN=".length);
        const plan = (await (
          await fetch(`${plans}/${planId}`, { credentials: "include" })
        ).json()) as { branchId: string; servicesTotal: number };
        const headers = {
          "content-type": "application/json",
          "X-Clinic-Branch-Id": plan.branchId,
          ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
        };
        const discount = Math.round(plan.servicesTotal / 10);
        const res = await fetch(`${plans}/${planId}/discount`, {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({ discountType: 1, discountValue: discount }),
        });
        type Slip = {
          servicesGrossTotal: number;
          servicesTotal: number;
          servicesDiscountAmount: number;
          planDiscountAmount: number;
          totalDiscountAmount: number;
          totalAmount: number;
          services: {
            chargedAmount: number;
            outstandingAmount: number;
            serviceId: string;
            originalPrice: number;
            price: number;
            quantity: number;
          }[];
        };
        const after = (await res.json()) as Slip;

        // Then the owner's own case (R-586): a line discounted by 50.000 đ on
        // the line itself, added through the inline-row endpoint on a live
        // catalog service (the slip's own may be a deleted leftover). It goes
        // on at the catalog's Giá sau giảm: a new line may not rise above it
        // (R-605, R-1235).
        const service = (
          (await (
            await fetch(
              `/api/v1/app/catalog-entries?clinicBranchId=${plan.branchId}&group=care_service&isActive=true&isDeleted=false&isDeleted=false&maxResultCount=50`,
              { credentials: "include" },
            )
          ).json()) as {
            items: { id: string; price: number | null; serviceConfig?: { priceAfterDiscount: number } | null }[];
          }
        ).items.find((item) => (item.serviceConfig?.priceAfterDiscount ?? item.price ?? 0) > 50_000)!;
        const linePrice = service.serviceConfig?.priceAfterDiscount ?? service.price ?? 0;
        const added = await fetch(`${plans}/${planId}/services`, {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({
            serviceId: service.id,
            price: linePrice,
            quantity: 1,
            discountType: 1,
            discountValue: 50_000,
          }),
        });
        const withLine = (await added.json()) as Slip;
        return {
          ok: res.ok && added.ok,
          gross: plan.servicesTotal,
          discount,
          after,
          withLine,
          linePrice,
          lineServiceId: service.id,
        };
      },
      { planId, plans: PLANS_API },
    );
    expect(figures.ok).toBeTruthy();
    expect(figures.gross).toBeGreaterThan(9);
    const net = figures.gross - figures.discount;
    expect(figures.after.totalAmount).toBe(net);
    // The one line carries the whole discount, so its Còn nợ is Thành tiền.
    expect(figures.after.services.map((s) => s.chargedAmount)).toEqual([net]);
    expect(figures.after.services.map((s) => s.outstandingAmount)).toEqual([net]);

    // With the discounted line on: gross prices, EVERY discount, and what is
    // owed — price − 50.000 lands as such, not as a bare net figure.
    const slip = figures.withLine;
    expect(slip.servicesGrossTotal).toBe(figures.gross + figures.linePrice);
    expect(slip.servicesDiscountAmount).toBe(50_000);
    expect(slip.planDiscountAmount).toBe(figures.discount);
    expect(slip.totalDiscountAmount).toBe(figures.discount + 50_000);
    const owed = figures.gross + figures.linePrice - figures.discount - 50_000;
    expect(slip.totalAmount).toBe(owed);
    expect(slip.services.reduce((sum, s) => sum + s.chargedAmount, 0)).toBe(owed);
    const grossOwed = figures.gross + figures.linePrice;

    await page.goto(`${slipUrl}?planTab=payment-v2`);
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    await expect.poll(() => statValue(page, "Doanh thu dự kiến")).toBe(owed);
    await page.getByRole("button", { name: "Tạo Phiếu Thanh Toán" }).click();
    const dialog = page.getByRole("dialog", { name: "Tạo phiếu thanh toán" });
    await expect(dialog).toBeVisible();

    // Each line offers its own after-discount amount, and prints it beside the box.
    const lines = dialog.locator(".pd-newpay-lines > li");
    await expect(lines).toHaveCount(2);
    for (const [index, line] of (await lines.all()).entries()) {
      const charged = slip.services[index].chargedAmount;
      await expect
        .poll(async () => money(await line.locator(".pd-newpay-due").innerText()))
        .toBe(charged);
      expect(money(await line.locator("b").innerText())).toBe(charged);

      // Giá gốc over Giá sau giảm: the giá gốc the slip holds for the line
      // (R-1102, over R-1045's Danh mục price), then what the line is charged.
      const { serviceId, originalPrice, price, quantity } = slip.services[index];
      if (serviceId === figures.lineServiceId) expect(originalPrice).toBe(figures.linePrice);
      const listed = (originalPrice || price) * quantity;
      const prices = line.locator(".pd-newpay-price");
      await expect(prices.nth(0)).toContainText("Giá gốc:");
      expect(money(await prices.nth(0).innerText())).toBe(listed);
      await expect(prices.nth(1)).toContainText("Giá sau giảm:");
      expect(money(await prices.nth(1).innerText())).toBe(charged);
      expect(listed).toBeGreaterThan(charged);
    }
    await dialog.locator(".pd-newpay-head--split input[type=checkbox]").check();
    const box = dialog.locator("input.pd-newpay-amount");
    await expect.poll(async () => Number((await box.inputValue()).replace(/\D/g, ""))).toBe(owed);

    // The plan block reads gross / every discount / net, and what is owed —
    // R-907 dropped "Còn lại" for "Còn nợ cần thanh toán" (owed, not left after typing).
    const fact = (label: string) =>
      dialog.locator(".pd-newpay-fact", {
        has: page.locator("span", { hasText: new RegExp(`^${label}$`) }),
      });
    expect(money(await fact("Tổng tiền").locator("span").last().innerText())).toBe(grossOwed);
    // P2910 splits "Giảm giá" into the doctor's (on the slip), this đợt's TN giảm and voucher.
    expect(money(await fact("Giảm giá bác sĩ").locator("span").last().innerText())).toBe(
      figures.discount + 50_000,
    );
    expect(money(await fact("Giảm giá thu ngân").locator("span").last().innerText())).toBe(0);
    expect(money(await fact("Voucher").locator("span").last().innerText())).toBe(0);
    expect(money(await fact("Tổng tiền sau giảm").locator("span").last().innerText())).toBe(owed);
    expect(money(await fact("Còn nợ cần thanh toán").locator("span").last().innerText())).toBe(owed);

    // Typing the gross figure is refused on the screen: the box stops at what
    // is owed after discount, no error line (bug list item 24, 5d238e37)…
    await box.fill(String(grossOwed));
    await expect.poll(async () => Number((await box.inputValue()).replace(/\D/g, ""))).toBe(owed);
    await expect(dialog.locator(".pd-newpay-error")).toHaveCount(0);

    // …and by the server, which is the side that actually guards the money.
    const refused = await page.evaluate(
      async ({ planId, plans, payments, gross }) => {
        const xsrf = document.cookie
          .split("; ")
          .find((c) => c.startsWith("XSRF-TOKEN="))
          ?.substring("XSRF-TOKEN=".length);
        const plan = (await (
          await fetch(`${plans}/${planId}`, { credentials: "include" })
        ).json()) as {
          patientId: string;
          branchId: string;
          dentistId: string;
          services: { id: string }[];
        };
        const res = await fetch(payments, {
          method: "POST",
          credentials: "include",
          headers: {
            "content-type": "application/json",
            "X-Clinic-Branch-Id": plan.branchId,
            ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
          },
          body: JSON.stringify({
            patientId: plan.patientId,
            clinicBranchId: plan.branchId,
            treatmentPlanId: planId,
            treatmentServiceIds: plan.services.map((s) => s.id),
            splitMode: 1,
            kind: 1,
            method: 1,
            amount: gross,
            staffId: plan.dentistId,
          }),
        });
        const body = (await res.json()) as { error?: { code?: string } };
        return { status: res.status, code: body.error?.code ?? "" };
      },
      { planId, plans: PLANS_API, payments: PAYMENTS_API, gross: grossOwed },
    );
    expect(refused.status).toBe(403);
    expect(refused.code).toBe("BlueDental:Billing:0092");

    // With no line ticked the only complaint is the missing service — the
    // "over the balance" one must not pile on top of it (R-588); ticking
    // again brings the cap back, so the box can never read past the balance.
    await dialog.locator(".pd-newpay-head--split input[type=checkbox]").uncheck();
    await expect(dialog.locator(".pd-newpay-error")).toHaveText("Bạn cần chọn ít nhất 1 dịch vụ");
    await dialog.locator(".pd-newpay-head--split input[type=checkbox]").check();
    await expect(dialog.locator(".pd-newpay-error")).toHaveCount(0);
    await box.fill(String(grossOwed));
    await expect.poll(async () => Number((await box.inputValue()).replace(/\D/g, ""))).toBe(owed);

    // The after-discount amount goes through and settles the slip.
    await box.fill(String(owed));
    await expect(dialog.locator(".pd-newpay-error")).toHaveCount(0);
    // Exported and ✓ (P2610): now the slip is settled.
    await saveAndSettle(page, dialog);
    await expect.poll(() => statValue(page, "Đã thanh toán")).toBe(owed);
    await expect.poll(() => statValue(page, "Công nợ")).toBe(0);

    // Persisted: a reload reads the same, and no line has anything left to offer.
    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    await expect.poll(() => statValue(page, "Đã thanh toán")).toBe(owed);
    await expect.poll(() => statValue(page, "Công nợ")).toBe(0);
    await page.getByRole("button", { name: "Tạo Phiếu Thanh Toán" }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".pd-newpay-empty")).toBeVisible();
  });

  test("Đơn giá reads the giá gốc, a lowered price is Giảm dịch vụ, and a raised one is its own Đơn giá", async ({
    page,
  }) => {
    // Staging 2026-09-28 (R-605): a 1.000.000 line edited to 910.000 still
    // prints Đơn giá 1.000.000, "Giảm giá" breaks down into four lines; a price
    // above the giá gốc is taken and printed as is (R-1396, over R-605's
    // refusal). The row has no inline edit any more
    // (R-957 — an edit dialog comes in its own task), so the price is set
    // through the real API and the table read back.
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    planCode = await createSlip(page);
    await page.locator(".tp-table .tp-code", { hasText: planCode }).click();
    await expect(page).toHaveURL(DETAIL_URL);
    const slipUrl = page.url().split("?")[0];
    const planId = slipUrl.split("/").pop() ?? "";

    // 20.000 đ off the slip itself, so "Giảm KHDT" has something to show.
    const opened = await page.evaluate(
      async ({ planId, plans }) => {
        const xsrf = document.cookie
          .split("; ")
          .find((c) => c.startsWith("XSRF-TOKEN="))
          ?.substring("XSRF-TOKEN=".length);
        const plan = (await (
          await fetch(`${plans}/${planId}`, { credentials: "include" })
        ).json()) as { branchId: string };
        const res = await fetch(`${plans}/${planId}/discount`, {
          method: "POST",
          credentials: "include",
          headers: {
            "content-type": "application/json",
            "X-Clinic-Branch-Id": plan.branchId,
            ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
          },
          body: JSON.stringify({ discountType: 1, discountValue: 20_000 }),
        });
        const slip = (await res.json()) as {
          services: { originalPrice: number; price: number; planDiscountShare: number }[];
        };
        return { ok: res.ok, line: slip.services[0] };
      },
      { planId, plans: PLANS_API },
    );
    expect(opened.ok).toBeTruthy();
    const list = opened.line.originalPrice;
    expect(list, "a catalog-priced line opens at its giá gốc").toBeGreaterThan(20_000);
    expect(opened.line.price).toBe(list);
    expect(opened.line.planDiscountShare).toBe(20_000);
    const cut = Math.max(Math.floor(list / 10 / 1000) * 1000, 1000);
    const lowered = list - cut;
    const vnd = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    const row = page.locator(".pdt-table tbody tr.ant-table-row").first();
    await expect(row).toBeVisible();
    const headers = await page.locator(".pdt-table thead th").allInnerTexts();
    const cell = (header: string) =>
      row.locator("td").nth(headers.findIndex((text) => text.trim() === header));
    const amountOf = async (header: string) => money(await cell(header).innerText());

    await expect.poll(() => amountOf("Đơn giá")).toBe(list);
    await expect.poll(() => amountOf("Giảm giá")).toBe(20_000);
    await expect.poll(() => amountOf("Thành tiền")).toBe(list - 20_000);
    // The pencil stays on an open, unpaid line, but no longer edits inline —
    // its modal is a later task (owner 2026-10-15).
    const pencil = row.getByRole("button", { name: "Chỉnh sửa" });
    await expect(pencil).toBeVisible();
    await pencil.click();
    await expect(row.locator("input")).toHaveCount(0);

    const putPrice = (price: number) =>
      page.evaluate(
        async ({ planId, plans, price }) => {
          const xsrf = document.cookie
            .split("; ")
            .find((c) => c.startsWith("XSRF-TOKEN="))
            ?.substring("XSRF-TOKEN=".length);
          const plan = (await (
            await fetch(`${plans}/${planId}`, { credentials: "include" })
          ).json()) as {
            branchId: string;
            services: { id: string; quantity: number; teeth: unknown[] }[];
          };
          const line = plan.services[0];
          const res = await fetch(`${plans}/${planId}/services/${line.id}`, {
            method: "PUT",
            credentials: "include",
            headers: {
              "content-type": "application/json",
              // The app asks in Vietnamese; the message must exist there (vi.json).
              "Accept-Language": "vi",
              "X-Clinic-Branch-Id": plan.branchId,
              ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
            },
            body: JSON.stringify({ price, quantity: line.quantity, teeth: line.teeth }),
          });
          const body = (await res.json()) as { error?: { code?: string; message?: string } };
          return { status: res.status, code: body.error?.code ?? "", message: body.error?.message ?? "" };
        },
        { planId, plans: PLANS_API, price },
      );

    // Above the giá gốc (BA 2026-12-24, R-1396): written, and the row lists the
    // raised price as its Đơn giá — no negative Giảm dịch vụ, only the slip's own.
    const raised = list + 100_000;
    const raisedPut = await putPrice(raised);
    expect(raisedPut.status, raisedPut.message).toBe(200);
    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    await expect.poll(() => amountOf("Đơn giá")).toBe(raised);
    await expect.poll(() => amountOf("Giảm giá")).toBe(20_000);
    await expect.poll(() => amountOf("Thành tiền")).toBe(raised - 20_000);
    await cell("Giảm giá").locator(".pdt-discount").hover();
    await expect(page.locator(".ant-tooltip:visible .pdt-discount-tip p").first()).toHaveText("Giảm dịch vụ: 0 đ");
    await page.mouse.move(0, 0);

    // Back under the giá gốc: written, Đơn giá reads the giá gốc again, and
    // the cut reads as Giảm dịch vụ.
    expect((await putPrice(lowered)).status).toBe(200);
    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);

    const readBack = async () => {
      await expect.poll(() => amountOf("Đơn giá")).toBe(list);
      await expect.poll(() => amountOf("Giảm giá")).toBe(cut + 20_000);
      await expect.poll(() => amountOf("Thành tiền")).toBe(list - cut - 20_000);
      await expect(page.locator(".pdt-stat")).toHaveCount(0);

      await cell("Giảm giá").locator(".pdt-discount").hover();
      const tip = page.locator(".ant-tooltip:visible .pdt-discount-tip p");
      await expect(tip).toHaveText([
        `Giảm dịch vụ: ${vnd(cut)} đ`,
        "Voucher dịch vụ: 0 đ",
        "Giảm KHDT: 20.000 đ",
        "Voucher KHDT: 0 đ",
      ]);
      await page.mouse.move(0, 0);
    };
    await readBack();

    // Persisted: another reload reads the same.
    await page.reload();
    await expect(page.locator(".pdt-crumb--current")).toHaveText(planCode);
    await readBack();

    // The slip's revenue follows the lower price — read on a money tab, where
    // the figures live.
    await tab(page, "Thanh toán").click();
    await expect.poll(() => statValue(page, "Doanh thu dự kiến")).toBe(list - cut - 20_000);
  });
});
