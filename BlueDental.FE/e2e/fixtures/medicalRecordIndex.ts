import { expect, type Locator, type Page } from "@playwright/test";

/**
 * "Mục lục bệnh án" folds its form rows (R-1345): only the open sheet's form
 * starts open, so a test that reaches for the copies of another form opens its
 * row first, as a user would.
 */

/** A form's row in the index, e.g. "Bìa hồ sơ bệnh án" or "3. Bệnh án chỉnh nha". */
export function formRow(page: Page, form: string): Locator {
  return page.locator(".pd-medical-form", { hasText: form });
}

/** Opens a form's row if it is folded, and returns it. */
export async function expandForm(page: Page, form: string): Promise<Locator> {
  const row = formRow(page, form);
  const toggle = row.locator(".pd-medical-form-toggle");
  // The open sheet's row opens itself once the sheets land; a click racing it
  // would fold it again, so look again until it stays open.
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass();
  return row;
}

/** "Mở hết": every form's copies listed at once. */
export async function expandAllForms(page: Page): Promise<void> {
  await page.locator(".pd-medical-index-tools").getByRole("button", { name: "Mở hết", exact: true }).click();
  await expect(page.locator('.pd-medical-form-toggle[aria-expanded="false"]')).toHaveCount(0);
}
