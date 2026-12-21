import { expect, test, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { SETS_API, clickAddSheet, openBenhAn, seedPatientWithSlips } from "./fixtures/medicalRecordSet";
import { call, createRunStaff, deleteStaff, firstBranchId } from "./fixtures/timekeepingStaff";

/**
 * Feature: mẫu 6 "Giấy đồng ý thực hiện phẫu thuật/thủ thuật" filled from the
 * staff record (BA 2026-12-21, R-1393): "Tôi tên là" = the doctor's Danh xưng
 * after its last "." (their name when there is none), "Chức danh" = their
 * Chức danh, the name under PHẪU THUẬT VIÊN = the whole Danh xưng, the one under
 * NGƯỜI BỆNH/THÂN NHÂN = the patient, and Ngày … tháng … năm 20… = Ngày thực hiện.
 * The doctor is the oldest slip's in the set. Every blank stays editable.
 *
 * Real stack: a doctor and a patient of the run's own, a set holding the
 * patient's slip, the staff record changed through the real API; the sheet is
 * read off the real UI. Nothing is intercepted.
 */

const STAFF = "/api/v1/app/staff";
const FORM = "Giấy đồng ý thực hiện phẫu thuật/thủ thuật";
const LIVE_CARD = ".pd-sheet-card:not(.pd-sheet-card--cancelled)";

function blank(page: Page, field: string) {
  return page.frameLocator(".mr-doc-frame").locator(`[data-medical-record-field="surgery-consent.${field}"]`);
}

/** Today on the clinic's calendar, as Ngày … tháng … năm 20… prints it. */
function clinicDay() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { day: of("day"), month: of("month"), yy: of("year").slice(2) };
}

async function setStaff(page: Page, id: string, patch: { jobTitle?: string | null; professionalTitle?: string | null }) {
  const read = (await call<Record<string, unknown>>(page, `${STAFF}/${id}`)).body;
  const res = await call(page, `${STAFF}/${id}`, { method: "PUT", json: { ...read, password: undefined, ...patch } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

/** Opens the patient's mẫu 6, adding one the first time; a fresh page, so the staff record is read again. */
async function openConsent(page: Page, patientId: string) {
  await openBenhAn(page, patientId);
  const cards = page.locator(".pd-medical-form", { hasText: FORM }).locator(LIVE_CARD);
  if ((await cards.count()) === 0) {
    await clickAddSheet(page, FORM);
    await expect(page.getByText("Đã thêm phiếu bệnh án").first()).toBeVisible();
  }
  await cards.first().locator(".pd-sheet-open").click();
  await expect(blank(page, "text.3")).toBeAttached();
}

async function expectDoctor(page: Page, said: string, title: string, signed: string) {
  await expect(blank(page, "text.1")).toHaveText(said);
  await expect(blank(page, "text.2")).toHaveText(title);
  await expect(blank(page, "text.16")).toHaveText(signed);
}

test.describe("Bệnh án — mẫu 6 filled from the doctor's Danh xưng and Chức danh (R-1393)", () => {
  test.describe.configure({ timeout: 240_000 });

  test("Tôi tên là, Chức danh, both signers and the day fill in; hand edits and the day survive a reload; the name stands in when the Danh xưng has no dot", async ({
    page,
  }) => {
    await login(page);
    const run = runId();
    const branch = await firstBranchId(page);
    const name = `Bác sĩ mẫu sáu ${run}`;
    const title = `Bs phụ trách chuyên môn ${run}`;
    // No space after the last dot, as staff often type it.
    const address = `BS.CKII.BÙI VĂN TỚI ${run}`;
    const doctor = await createRunStaff(page, branch, run, {
      name,
      isDentist: true,
      jobTitle: address,
      professionalTitle: title,
    });
    try {
      const patient = await seedPatientWithSlips(page, 1, { staffId: doctor.id });
      const made = await call(page, SETS_API, {
        method: "POST",
        json: { patientId: patient.id, treatmentPlanIds: patient.slips.map((slip) => slip.id), visibleForms: [] },
      });
      expect(made.status, JSON.stringify(made.body)).toBe(200);

      await openConsent(page, patient.id);
      await expectDoctor(page, `BÙI VĂN TỚI ${run}`, title, address);
      const patientName = (await blank(page, "text.3").textContent())?.trim() ?? "";
      expect(patientName).not.toBe("");
      await expect(blank(page, "text.20")).toHaveText(patientName);
      const today = clinicDay();
      await expect(blank(page, "text.17")).toHaveText(today.day);
      await expect(blank(page, "text.18")).toHaveText(today.month);
      await expect(blank(page, "text.19")).toHaveText(today.yy);

      // Several dots and spaces round it: what follows the last dot, trimmed.
      await setStaff(page, doctor.id, { jobTitle: `  ThS.BS. Trần Thị Mẫu ${run}  ` });
      await openConsent(page, patient.id);
      await expectDoctor(page, `Trần Thị Mẫu ${run}`, title, `ThS.BS. Trần Thị Mẫu ${run}`);

      // Nothing after the last dot, or no dot at all: the name on the staff record.
      await setStaff(page, doctor.id, { jobTitle: "BS." });
      await openConsent(page, patient.id);
      await expectDoctor(page, name, title, "BS.");
      await setStaff(page, doctor.id, { jobTitle: `Bác sĩ Không Chấm ${run}` });
      await openConsent(page, patient.id);
      await expectDoctor(page, name, title, `Bác sĩ Không Chấm ${run}`);

      // No Danh xưng and no Chức danh: the name, and Chức danh left blank.
      await setStaff(page, doctor.id, { jobTitle: null, professionalTitle: null });
      await openConsent(page, patient.id);
      await expectDoctor(page, name, "", name);

      // Back to the full record; a hand-typed name and a picked day are kept.
      await setStaff(page, doctor.id, { jobTitle: address, professionalTitle: title });
      await openConsent(page, patient.id);
      await expectDoctor(page, `BÙI VĂN TỚI ${run}`, title, address);
      const typed = `Người khác ký ${run}`;
      await blank(page, "text.1").fill(typed);
      const picker = page.locator(".pd-medical-date");
      await expect(picker).toContainText("Ngày thực hiện");
      // A masked input (DD/MM/YYYY): clicked at its left edge the day is the part selected.
      await picker.locator("input").click({ position: { x: 6, y: 10 } });
      await picker.locator("input").pressSequentially("15082026");
      await picker.locator("input").press("Enter");
      await expect(blank(page, "text.17")).toHaveText("15");
      await expect(blank(page, "text.18")).toHaveText("08");
      await expect(blank(page, "text.19")).toHaveText("26");
      await page.locator(".pd-medical-bar").getByRole("button", { name: "Lưu" }).click();
      await expect(page.getByText("Đã lưu phiếu bệnh án").first()).toBeVisible();

      await page.reload();
      await openConsent(page, patient.id);
      await expect(blank(page, "text.1")).toHaveText(typed);
      await expect(blank(page, "text.2")).toHaveText(title);
      await expect(blank(page, "text.16")).toHaveText(address);
      await expect(blank(page, "text.20")).toHaveText(patientName);
      await expect(blank(page, "text.17")).toHaveText("15");
      await expect(blank(page, "text.18")).toHaveText("08");
      await expect(blank(page, "text.19")).toHaveText("26");
      await expect(page.locator(".pd-medical-date input")).toHaveValue("15/08/2026");
    } finally {
      await deleteStaff(page, doctor.id);
    }
  });
});
