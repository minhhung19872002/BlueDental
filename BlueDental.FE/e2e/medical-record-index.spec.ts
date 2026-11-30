import { expect, test, type Page } from "@playwright/test";
import { login } from "./fixtures/auth";
import { call } from "./fixtures/timekeepingStaff";
import { formRow } from "./fixtures/medicalRecordIndex";
import {
  SETS_API,
  SHEETS_API,
  cancelSheet,
  openBenhAn,
  seedPatientWithSlips,
} from "./fixtures/medicalRecordSet";

/**
 * Feature: "Mục lục bệnh án" redrawn after the clinic's Main.dc.html (R-1345).
 *
 * Under the set picker: a search "Tìm mục hồ sơ, bản…", "N mục · M bản" and
 * "Mở hết / Thu gọn"; each form a folding row (caret, colour square, name,
 * copy count, "+"), every row starting open (R-1350); its copies nested
 * under it as `Bản NN` over the date line, with no chip but "Đã hủy" (the BA
 * dropped the mockup's "Tất cả phiếu" / "DT01 +2" tags).
 *
 * Real stack: each test seeds its own patient, set and sheets through the API
 * and reads the index the app renders. Nothing is intercepted.
 */

const FORMS = 12;
const COVER = "1. Bìa hồ sơ bệnh án";
const CARE = "9. Phiếu chăm sóc";

const tools = (page: Page) => page.locator(".pd-medical-index-tools");
const search = (page: Page) => page.getByRole("searchbox", { name: "Tìm mục hồ sơ" });
const summary = (page: Page) => page.locator(".pd-medical-index-summary > span").first();
const toggles = (page: Page, expanded: boolean) =>
  page.locator(`.pd-medical-form-toggle[aria-expanded="${expanded}"]`);

/**
 * A patient whose one set holds Bìa ×2 (Bản 01 cancelled), Bệnh án ngoại trú
 * ×1 and Phiếu chăm sóc ×1. Returns the patient's id.
 */
async function seedIndex(page: Page, hideCancelledSheets: boolean): Promise<string> {
  const patient = await seedPatientWithSlips(page, 1);
  const set = await call<{ id: string }>(page, SETS_API, {
    method: "POST",
    json: {
      patientId: patient.id,
      treatmentPlanIds: [patient.slips[0].id],
      visibleForms: [],
      hideCancelledSheets,
    },
  });
  expect(set.status, JSON.stringify(set.body)).toBe(200);
  const add = async (form: number, title: string) => {
    const made = await call<{ id: string }>(page, SHEETS_API, {
      method: "POST",
      json: { patientId: patient.id, recordSetId: set.body.id, form, title },
    });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    return made.body.id;
  };
  const firstCover = await add(1, "Bìa hồ sơ bệnh án");
  await add(1, "Bìa hồ sơ bệnh án");
  await add(2, "Bệnh án ngoại trú Răng Hàm Mặt");
  await add(9, "Phiếu chăm sóc");
  expect(await cancelSheet(page, firstCover, "E2E R-1345")).toBe(200);
  return patient.id;
}

test.describe("Mục lục bệnh án — R-1345", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("rows start open (R-1350); a caret, Thu gọn and Mở hết fold and unfold them", async ({
    page,
  }) => {
    const patientId = await seedIndex(page, false);
    await openBenhAn(page, patientId);

    await expect(page.locator(".pd-medical-form")).toHaveCount(FORMS);
    await expect(summary(page)).toHaveText(`${FORMS} mục · 4 bản`);

    // A long name wraps under itself, as in Main.dc.html: it never runs on under
    // its count and "+", and the list never scrolls sideways.
    const layout = await page.locator(".pd-medical-forms").evaluate((list) => ({
      sideways: list.scrollWidth - list.clientWidth,
      // The name's box keeps its width when its text spills out of it, so
      // look at what it holds, not where it sits.
      overlaps: [...list.querySelectorAll<HTMLElement>(".pd-medical-form-name")]
        .filter((name) => name.scrollWidth > name.clientWidth + 1)
        .map((name) => name.textContent),
      wrapped: [...list.querySelectorAll(".pd-medical-form-name")].filter(
        (name) => name.getBoundingClientRect().height > 24,
      ).length,
    }));
    expect(layout.sideways).toBeLessThanOrEqual(0);
    expect(layout.overlaps).toEqual([]);
    expect(layout.wrapped, "the longest names take a second line").toBeGreaterThan(0);

    // Every row starts open, every copy listed (R-1350); the open sheet's form
    // is the one marked active.
    await expect(toggles(page, false)).toHaveCount(0);
    await expect(toggles(page, true)).toHaveCount(FORMS);
    await expect(page.locator(".pd-sheet-card")).toHaveCount(4);
    const activeRow = page.locator(".pd-medical-form--active");
    await expect(activeRow).toHaveCount(1);
    await expect(activeRow.locator(".pd-sheet-card--active")).toHaveCount(1);

    // Opening another sheet folds nothing.
    await formRow(page, CARE).locator(".pd-sheet-card").click();
    await expect(formRow(page, CARE)).toHaveClass(/pd-medical-form--active/);
    await expect(toggles(page, false)).toHaveCount(0);

    await tools(page).getByRole("button", { name: "Thu gọn", exact: true }).click();
    await expect(toggles(page, true)).toHaveCount(0);
    await expect(page.locator(".pd-sheet-card")).toHaveCount(0);

    // A caret opens one row on its own.
    const care = formRow(page, CARE);
    await care.locator(".pd-medical-form-toggle").click();
    await expect(care.locator(".pd-medical-form-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(care.locator(".pd-sheet-card")).toHaveCount(1);
    await expect(page.locator(".pd-sheet-card")).toHaveCount(1);
    await care.locator(".pd-medical-form-toggle").click();
    await expect(care.locator(".pd-sheet-card")).toHaveCount(0);

    await tools(page).getByRole("button", { name: "Mở hết", exact: true }).click();
    await expect(toggles(page, false)).toHaveCount(0);
    await expect(page.locator(".pd-sheet-card")).toHaveCount(4);

    // The count badge, and the copies as Bản NN — the cancelled one struck,
    // reading "Đã hủy", and no other chip on any copy.
    const cover = formRow(page, COVER);
    await expect(cover.locator(".pd-medical-form-count")).toHaveText("2");
    await expect(cover.locator(".pd-medical-form-count")).toHaveAttribute("title", "2 bản");
    await expect(cover.locator(".pd-sheet-copy")).toHaveText(["Bản 01", "Bản 02"]);
    const cancelled = cover.locator(".pd-sheet-card--cancelled");
    await expect(cancelled).toHaveCount(1);
    await expect(cancelled.locator(".pd-sheet-copy")).toHaveText("Bản 01");
    await expect(cancelled.locator(".pd-sheet-copy")).toHaveCSS("text-decoration-line", "line-through");
    await expect(page.locator(".pd-sheet-status")).toHaveText(["Đã hủy"]);
    await expect(page.locator(".pd-medical-forms")).not.toContainText("Tất cả phiếu");
    await expect(cover.locator(".pd-sheet-card").last().locator(".pd-sheet-meta")).toHaveText(
      /^Tạo: \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/,
    );
  });

  test("the search is blind to accents, finds a copy by Bản NN, says when nothing matches, and Xoá clears it", async ({
    page,
  }) => {
    const patientId = await seedIndex(page, false);
    await openBenhAn(page, patientId);
    await expect(summary(page)).toHaveText(`${FORMS} mục · 4 bản`);

    // A form's name without its accents: that form alone, open, every copy listed.
    await search(page).fill("cham soc");
    await expect(summary(page)).toHaveText("1 mục khớp");
    await expect(page.locator(".pd-medical-form")).toHaveCount(1);
    await expect(formRow(page, CARE).locator(".pd-medical-form-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(formRow(page, CARE).locator(".pd-sheet-card")).toHaveCount(1);

    // A copy's number: only Bìa has a second copy, and only that copy is listed.
    await search(page).fill("Bản 02");
    await expect(summary(page)).toHaveText("1 mục khớp");
    await expect(page.locator(".pd-medical-form")).toHaveCount(1);
    await expect(formRow(page, COVER).locator(".pd-sheet-copy")).toHaveText(["Bản 02"]);
    // The badge still counts the form's copies, not the matches.
    await expect(formRow(page, COVER).locator(".pd-medical-form-count")).toHaveText("2");

    await search(page).fill("khong co muc nay");
    await expect(page.locator(".pd-medical-form")).toHaveCount(0);
    await expect(page.locator(".pd-medical-no-match")).toHaveText(
      "Không tìm thấy mục nào khớp “khong co muc nay”.",
    );
    await expect(summary(page)).toHaveText("0 mục khớp");

    await tools(page).getByRole("button", { name: "Xoá tìm kiếm" }).click();
    await expect(search(page)).toHaveValue("");
    await expect(page.locator(".pd-medical-form")).toHaveCount(FORMS);
    await expect(summary(page)).toHaveText(`${FORMS} mục · 4 bản`);
    await expect(page.locator(".pd-medical-no-match")).toHaveCount(0);
  });

  test("a set hiding its cancelled copies leaves them out of the count and the summary", async ({ page }) => {
    const patientId = await seedIndex(page, true);
    await openBenhAn(page, patientId);

    await expect(summary(page)).toHaveText(`${FORMS} mục · 3 bản`);
    const cover = formRow(page, COVER);
    await expect(cover.locator(".pd-medical-form-count")).toHaveText("1");
    await expect(cover.locator(".pd-medical-form-count")).toHaveAttribute("title", "1 bản");

    await tools(page).getByRole("button", { name: "Mở hết", exact: true }).click();
    // The live copy keeps its number among all the form's copies (R-1331).
    await expect(cover.locator(".pd-sheet-copy")).toHaveText(["Bản 02"]);
    await expect(page.locator(".pd-sheet-card--cancelled")).toHaveCount(0);
    await expect(page.locator(".pd-sheet-status")).toHaveCount(0);
  });
});
