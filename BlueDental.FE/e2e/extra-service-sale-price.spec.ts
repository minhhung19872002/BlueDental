import { expect, test } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { openExtraServiceDialog } from "./fixtures/extraService";
import { openDropdown, openNewSlip } from "./fixtures/ledgerReceipt";
import {
  browserFetch,
  createSaleService,
  LIST_PRICE,
  patientBranch,
  PLANS_API,
  SALE_PRICE,
  slipLines,
  slipMoney,
  vnd,
} from "./fixtures/saleService";

/**
 * R-1235 — "Thêm dịch vụ phát sinh" prices the service at Danh mục's "Giá sau
 * giảm", as Phiếu tư vấn and Chuyển đổi (R-1184) do: a 300.000 đ service with
 * 10% off reads and is written at 270.000 đ — the BA's "phần thêm dịch vụ phát
 * sinh chưa lấy giá sau giảm" (2026-11-15).
 *
 * R-1396 (BA 2026-12-24) — that price is no longer a ceiling: Đơn giá may be
 * typed above it, the giá gốc stays 270.000 đ, and the line is listed at the
 * higher price with nothing taken off.
 *
 * Real stack: real login, real API, real PostgreSQL; the catalog entry and the
 * slip are written through the API with the browser's own session.
 */

const ABOVE_SALE = "Đơn giá không được lớn hơn giá gốc của dịch vụ.";
const RAISED = 280_000;

test("Thêm dịch vụ phát sinh sells the service at its Giá sau giảm and lets Đơn giá go above it", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await login(page);
  const { patientId, slip } = await openNewSlip(page);
  const branch = await patientBranch(page, patientId);

  const name = `e2e phát sinh giá sau giảm ${runId()}`;
  const entry = await createSaleService(page, branch, name);

  const dialog = await openExtraServiceDialog(page);
  await dialog.getByRole("combobox", { name: /Bác sĩ tư vấn(?! 2)/ }).click();
  const advisor = openDropdown(page).locator(".ant-select-item-option").first();
  await expect(advisor).toBeVisible();
  await advisor.click();

  const picker = dialog.getByRole("combobox", { name: /Thêm dịch vụ mới/ });
  await picker.click();
  await picker.pressSequentially(name);
  const option = openDropdown(page, ".tp-service-dropdown")
    .locator(".ant-select-item-option:has(.tp-opt-service)")
    .filter({ hasText: name });
  await expect(option).toHaveCount(1, { timeout: 15_000 });
  // The option offers the price the line will be written at.
  await expect(option.locator(".tp-opt-price")).toHaveText(vnd(SALE_PRICE));
  await option.click();

  // Đơn giá starts at the sale price; one unit, nothing taken off on top of it.
  const unitPrice = dialog.locator(".tp-create-money input").first();
  await expect(unitPrice).toHaveValue("270.000");
  const summary = dialog.locator(".tp-create-summary b");
  await expect(summary).toHaveText([vnd(SALE_PRICE), vnd(0), vnd(SALE_PRICE)]);

  // Above the sale price: no error, and the summary follows the typed price.
  await unitPrice.fill(String(RAISED));
  await expect(summary).toHaveText([vnd(RAISED), vnd(0), vnd(RAISED)]);
  await expect(dialog.getByText(ABOVE_SALE)).toHaveCount(0);

  await dialog.locator(".tp-tooth-btn").click();
  const teeth = page.getByRole("dialog", { name: "Chọn răng" });
  await expect(teeth).toBeVisible();
  await teeth.getByRole("button", { name: "Răng 15", exact: true }).click();
  await teeth.locator(".tp-teeth-foot button").click();
  await expect(teeth).toBeHidden();

  const added = page.waitForResponse(
    (res) => /\/services$/.test(new URL(res.url()).pathname) && res.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Lưu" }).click();
  const response = await added;
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(dialog).toBeHidden();

  // Read back on a separate request: written at 280.000 đ, its giá gốc still
  // the sale price, and the raise is not a discount.
  const line = (await slipLines(page, branch, slip.id)).find((item) => item.serviceId === entry.id);
  expect(line).toBeDefined();
  expect(line!.price).toBe(RAISED);
  expect(line!.originalPrice).toBe(SALE_PRICE);
  expect(line!.effectiveAmount).toBe(RAISED);
  expect(line!.serviceDiscountAmount).toBe(0);

  // The slip table, reloaded, prints the raised price — never the list price,
  // nor the lower giá gốc as its Đơn giá.
  await page.reload();
  const row = page.locator(".pdt-table tbody tr.ant-table-row", { hasText: name });
  await expect(row).toContainText(vnd(RAISED));
  await expect(row).not.toContainText(vnd(LIST_PRICE));
  await expect(row).not.toContainText(vnd(SALE_PRICE));

  // The server holds no ceiling either: the list price sent straight to the
  // API is added, its giá gốc the sale price, nothing counted off.
  const accepted = await browserFetch<unknown>(page, branch, {
    method: "POST",
    url: `${PLANS_API}/${slip.id}/services`,
    body: {
      serviceId: entry.id,
      price: LIST_PRICE,
      quantity: 1,
      discountType: 0,
      discountValue: 0,
      teeth: [{ toothCode: 16, selected: true }],
    },
  });
  expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
  const after = (await slipLines(page, branch, slip.id)).filter((item) => item.serviceId === entry.id);
  expect(after).toHaveLength(2);
  const listed = after.find((item) => item.price === LIST_PRICE);
  expect(listed).toBeDefined();
  expect(listed!.originalPrice).toBe(SALE_PRICE);
  expect(listed!.serviceDiscountAmount).toBe(0);

  // The slip (its own first line plus these two) lists both new lines at their
  // raised prices, with nothing off.
  const money = await slipMoney(page, branch, slip.id);
  expect(money.servicesGrossTotal).toBe(slip.price + RAISED + LIST_PRICE);
  expect(money.servicesDiscountAmount).toBe(0);
  expect(money.totalAmount).toBe(slip.price + RAISED + LIST_PRICE);
});
