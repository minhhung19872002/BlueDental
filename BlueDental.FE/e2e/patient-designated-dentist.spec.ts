import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { BRANCH2_USER, freeSlot, login, runId } from "./fixtures/auth";
import { OFF, setDayOff } from "./fixtures/lichNghi";
import { removeTicket, TICKETS, call as ticketCall } from "./fixtures/marketingTicket";
import { bookVisitToday, cardOf } from "./fixtures/receptionBoard";
import {
  call,
  clinicToday,
  createRunStaff,
  deleteStaff,
  firstBranchId,
  RUN_STAFF_PASSWORD,
  type RunStaff,
} from "./fixtures/timekeepingStaff";

/**
 * F-99 / R-1356 (BA 2026-12-01): "Bác sĩ chỉ định" on the patient card, under
 * Lịch hẹn gần nhất. It is a default, not a lock: every new booking of the
 * patient — Tạo lịch hẹn, Tạo tiếp nhận, Đặt lịch hẹn from a Ticket, Hẹn tái
 * khám / Đổi lịch hẹn on Tiếp nhận — opens with it, the user may pick someone
 * else, bookings already made keep their doctor, and a designated doctor OFF
 * on the picked day stays named while Lưu is refused.
 *
 * Real stack throughout: the run's dentists, patients, days off and tickets are
 * written through the real API; nothing is intercepted.
 */

const PATIENTS = "/api/v1/app/patients";
const APPOINTMENTS = "/api/v1/app/appointments";
const INVALID = "BlueDental:Patient:0042";
const OFF_MESSAGE = "Bác sĩ chỉ định nghỉ vào ngày này, vui lòng chọn bác sĩ khác";

interface Patient {
  id: string;
  patientCode: string;
  designatedDentistId?: string | null;
}

interface Booking {
  id: string;
  dentistId: string;
  patientId: string;
}

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" → the DD/MM/YYYY the date inputs take. */
function typed(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

const designatedUrl = (patientId: string) => `${PATIENTS}/${patientId}/designated-dentist`;

async function createPatient(page: Page, branchId: string, label: string): Promise<Patient> {
  const suffix = `${Date.now()}`.slice(-8);
  const res = await call<Patient>(page, PATIENTS, {
    method: "POST",
    branchId,
    json: { firstName: `Chỉ định ${label} ${suffix}`, lastName: "E2E", gender: "male", phoneNumber: `07${suffix}` },
  });
  expect(res.status, JSON.stringify(res.body.error)).toBe(200);
  return res.body;
}

async function designate(page: Page, branchId: string, patientId: string, dentistId: string | null) {
  return call<Patient>(page, designatedUrl(patientId), { method: "PUT", branchId, json: { dentistId } });
}

async function readDesignated(page: Page, branchId: string, patientId: string): Promise<string | null> {
  const res = await call<Patient>(page, `${PATIENTS}/${patientId}`, { branchId });
  expect(res.status).toBe(200);
  return res.body.designatedDentistId ?? null;
}

async function bookingsOf(page: Page, branchId: string, patientId: string): Promise<Booking[]> {
  const res = await call<{ items: Booking[] }>(
    page, `${APPOINTMENTS}?PatientId=${patientId}&MaxResultCount=100`, { branchId },
  );
  expect(res.status).toBe(200);
  return (res.body.items ?? []).filter((b) => b.patientId === patientId);
}

/** The editor's mask-mode day picker: click the day cell and type the digits bare. */
async function typeEditorDay(dialog: Locator, day: string) {
  const date = dialog.getByPlaceholder("Chọn thời điểm");
  await date.click({ position: { x: 4, y: 8 } });
  await date.pressSequentially(typed(day).replace(/\D/g, ""));
  await date.press("Enter");
  await expect(date).toHaveValue(typed(day));
}

async function chooseSlot(dialog: Locator, { day, time }: ReturnType<typeof freeSlot>) {
  const date = dialog.getByPlaceholder("Chọn thời điểm");
  await date.click({ position: { x: 4, y: 8 } });
  await date.pressSequentially(day.replace(/\D/g, ""));
  await date.press("Enter");
  await expect(date).toHaveValue(day);
  const clock = dialog.getByPlaceholder("HH:mm");
  await clock.fill(time);
  await clock.press("Enter");
  await expect(clock).toHaveValue(time);
}

const doctorFieldOf = (dialog: Locator) => dialog.locator(".appt-field").filter({ hasText: /Chọn bác sĩ/ }).first();

async function pickSearchOption(page: Page, field: Locator, text: string) {
  await field.getByRole("combobox").click();
  const search = page.locator("#ss-portal-dropdown .ss-search-input");
  if (await search.count()) await search.fill(text);
  await page.locator("#ss-portal-dropdown [role=option]").filter({ hasText: text }).first().click();
}

async function pickEditorPatient(page: Page, dialog: Locator, code: string) {
  const field = dialog.locator(".appt-field").filter({ hasText: /Chọn bệnh nhân/ }).first();
  await pickSearchOption(page, field, code);
  await expect(field).toContainText(code);
}

/** Opens Tạo lịch hẹn on the patient's Lịch hẹn tab — the patient fixed. */
async function openPatientBooking(page: Page, patientId: string) {
  await page.goto(`/patient/${patientId}?tab=appointment`);
  await page.getByRole("button", { name: "Tạo lịch hẹn mới" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo lịch hẹn" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Counts appointment POSTs from now on: Lưu refused must send none. */
function countBookingPosts(page: Page) {
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === APPOINTMENTS) posts += 1;
  });
  return () => posts;
}

async function openSession(browser: Browser, credentials: { userName: string; password: string }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, credentials);
  return { context, page };
}

test.describe("Bác sĩ chỉ định (F-99)", () => {
  let branchId: string;
  let run: string;
  let d1: RunStaff;
  let d2: RunStaff;
  let d1Name: string;
  let d2Name: string;
  let p1: Patient;
  let p2: Patient;
  let p3: Patient;
  const extraStaff: string[] = [];
  /** Staff a test deleted itself; afterEach skips them. */
  const gone = new Set<string>();

  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    branchId = await firstBranchId(page);
    run = `${runId()}${test.info().workerIndex}`;
    d1Name = `BSChiDinhMot${run}`;
    d2Name = `BSChiDinhHai${run}`;
    d1 = await createRunStaff(page, branchId, `cd1${run}`, { name: d1Name, isDentist: true });
    d2 = await createRunStaff(page, branchId, `cd2${run}`, { name: d2Name, isDentist: true });
    p1 = await createPatient(page, branchId, "một");
    p2 = await createPatient(page, branchId, "hai");
    p3 = await createPatient(page, branchId, "ba");
    expect((await designate(page, branchId, p1.id, d1.id)).status).toBe(200);
    expect((await designate(page, branchId, p2.id, d2.id)).status).toBe(200);
  });

  test.afterEach(async ({ page }) => {
    for (const patient of [p1, p2, p3]) {
      if (!patient) continue;
      for (const booking of await bookingsOf(page, branchId, patient.id)) {
        await call(page, `${APPOINTMENTS}/${booking.id}`, { method: "DELETE", branchId });
      }
    }
    for (const id of [d1?.id, d2?.id, ...extraStaff.splice(0)]) if (id && !gone.has(id)) await deleteStaff(page, id);
    gone.clear();
  });

  test("API: only an active dentist of the branch may be designated, null clears, other branches are refused", async ({
    page,
    browser,
  }) => {
    const set = await designate(page, branchId, p3.id, d2.id);
    expect(set.status).toBe(200);
    expect(set.body.designatedDentistId).toBe(d2.id);
    expect(await readDesignated(page, branchId, p3.id)).toBe(d2.id);

    // Not ticked "Bác sĩ".
    const assistant = await createRunStaff(page, branchId, `cda${run}`, { name: `TroThu${run}`, isAssistant: true });
    extraStaff.push(assistant.id);
    const notDentist = await designate(page, branchId, p3.id, assistant.id);
    expect(notDentist.body.error?.code).toBe(INVALID);

    // No such staff.
    const unknown = await designate(page, branchId, p3.id, "0f0f0f0f-0000-4000-8000-000000000001");
    expect(unknown.body.error?.code).toBe(INVALID);
    expect(await readDesignated(page, branchId, p3.id)).toBe(d2.id);

    // A dentist since deleted.
    const removed = await createRunStaff(page, branchId, `cdg${run}`, { name: `BSDaXoa${run}`, isDentist: true });
    await deleteStaff(page, removed.id);
    const deleted = await designate(page, branchId, p3.id, removed.id);
    expect(deleted.body.error?.code).toBe(INVALID);

    // Null clears.
    const cleared = await designate(page, branchId, p3.id, null);
    expect(cleared.status).toBe(200);
    expect(await readDesignated(page, branchId, p3.id)).toBeNull();

    // An account of another branch cannot touch this branch's patient.
    const other = await openSession(browser, BRANCH2_USER);
    try {
      const refused = await call(other.page, designatedUrl(p3.id), { method: "PUT", json: { dentistId: d1.id } });
      expect([403, 404]).toContain(refused.status);
    } finally {
      await other.context.close();
    }
    expect(await readDesignated(page, branchId, p3.id)).toBeNull();
  });

  test("the card sets, changes and clears it, each kept over a reload — with no appointment at all", async ({ page }) => {
    await page.goto(`/patient/${p3.id}?tab=profile`);
    const picker = page.locator(".pd-designated-doctor-picker");
    await expect(picker).toBeVisible({ timeout: 15_000 });
    await expect(picker).toContainText("Bác sĩ chỉ định");

    await pickSearchOption(page, picker, d1Name);
    await expect(page.getByText("Đã lưu bác sĩ chỉ định")).toBeVisible();
    await page.reload();
    await expect(picker).toContainText(d1Name);
    expect(await readDesignated(page, branchId, p3.id)).toBe(d1.id);

    await pickSearchOption(page, picker, d2Name);
    await expect(page.getByText("Đã lưu bác sĩ chỉ định").first()).toBeVisible();
    await page.reload();
    await expect(picker).toContainText(d2Name);
    expect(await readDesignated(page, branchId, p3.id)).toBe(d2.id);

    await picker.hover();
    await picker.locator(".ss-icon--clear").dispatchEvent("mousedown");
    await expect(page.getByText("Đã bỏ bác sĩ chỉ định")).toBeVisible();
    await page.reload();
    await expect(picker).not.toContainText(d2Name);
    expect(await readDesignated(page, branchId, p3.id)).toBeNull();
  });

  test("an account without patient.update sees it read-only, and the server refuses it", async ({ page, browser }) => {
    const roleName = `Chỉ định xem ${run}`;
    const role = await call<{ id: string }>(page, "/api/identity/roles", {
      method: "POST",
      json: { name: roleName, isDefault: false, isPublic: true },
    });
    expect(role.status).toBe(200);
    try {
      const granted = await call(
        page,
        `/api/permission-management/permissions?providerName=R&providerKey=${encodeURIComponent(roleName)}`,
        {
          method: "PUT",
          json: {
            // BlueDental.Staff lists the doctors every picker names; Patient.Update is what is withheld.
            permissions: ["BlueDental.patient.read", "BlueDental.appointment.read", "BlueDental.Staff", "BlueDental.Staff.View"].map((name) => ({ name, isGranted: true })),
          },
        },
      );
      expect(granted.status).toBe(204);
      const viewer = await createRunStaff(page, branchId, `cdv${run}`, { name: `XemChiDinh${run}`, roleNames: [roleName] });
      extraStaff.push(viewer.id);

      const limited = await openSession(browser, { userName: `tk-e2e-cdv${run}`, password: RUN_STAFF_PASSWORD });
      try {
        await limited.page.goto(`/patient/${p1.id}?tab=profile`);
        const picker = limited.page.locator(".pd-designated-doctor-picker");
        await expect(picker).toContainText(d1Name, { timeout: 15_000 });
        await expect(picker.locator(".ss-wrapper--disabled")).toHaveCount(1);
        const refused = await call(limited.page, designatedUrl(p1.id), { method: "PUT", branchId, json: { dentistId: d2.id } });
        expect(refused.status).toBe(403);
      } finally {
        await limited.context.close();
      }
      expect(await readDesignated(page, branchId, p1.id)).toBe(d1.id);
    } finally {
      await call(page, `/api/identity/roles/${role.body.id}`, { method: "DELETE" });
    }
  });

  test("Tạo lịch hẹn opens with it, another doctor may be picked, and bookings made keep their doctor", async ({ page }) => {
    // 1. Filled in, and saved as is.
    let dialog = await openPatientBooking(page, p1.id);
    await expect(doctorFieldOf(dialog)).toContainText(d1Name);
    await chooseSlot(dialog, freeSlot(run, 11));
    await dialog.getByPlaceholder("Nội dung đặt lịch").fill(`Chỉ định giữ ${run}`);
    let saved = page.waitForResponse((r) => new URL(r.url()).pathname === APPOINTMENTS && r.request().method() === "POST");
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await saved).status()).toBe(200);
    await expect(dialog).toBeHidden();

    // 2. Changed to D2 for this one booking only.
    dialog = await openPatientBooking(page, p1.id);
    await expect(doctorFieldOf(dialog)).toContainText(d1Name);
    await chooseSlot(dialog, freeSlot(run, 12));
    await pickSearchOption(page, doctorFieldOf(dialog), d2Name);
    await expect(doctorFieldOf(dialog)).toContainText(d2Name);
    await dialog.getByPlaceholder("Nội dung đặt lịch").fill(`Chỉ định đổi ${run}`);
    saved = page.waitForResponse((r) => new URL(r.url()).pathname === APPOINTMENTS && r.request().method() === "POST");
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await saved).status()).toBe(200);
    await expect(dialog).toBeHidden();

    const booked = await bookingsOf(page, branchId, p1.id);
    expect(booked.map((b) => b.dentistId).sort()).toEqual([d1.id, d2.id].sort());
    // Picking another doctor in the dialog does not move the designation.
    expect(await readDesignated(page, branchId, p1.id)).toBe(d1.id);

    // 3. A new designation leaves the bookings already made alone.
    expect((await designate(page, branchId, p1.id, d2.id)).status).toBe(200);
    const after = await bookingsOf(page, branchId, p1.id);
    expect(after.map((b) => b.dentistId).sort()).toEqual(booked.map((b) => b.dentistId).sort());
    dialog = await openPatientBooking(page, p1.id);
    await expect(doctorFieldOf(dialog)).toContainText(d2Name);
  });

  test("Lịch hẹn: switching patient swaps the filled-in doctor, a doctor picked by hand stays", async ({ page }) => {
    await page.goto("/calendar/list");
    await page.getByRole("button", { name: /Tạo lịch hẹn/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Tạo lịch hẹn" });
    await expect(dialog).toBeVisible();
    const doctor = doctorFieldOf(dialog);
    await chooseSlot(dialog, freeSlot(run, 13));

    await pickEditorPatient(page, dialog, p1.patientCode);
    await expect(doctor).toContainText(d1Name);
    await pickEditorPatient(page, dialog, p2.patientCode);
    await expect(doctor).toContainText(d2Name);
    await expect(doctor).not.toContainText(d1Name);
    // No designation: the filled-in doctor goes.
    await pickEditorPatient(page, dialog, p3.patientCode);
    await expect(doctor).not.toContainText(d2Name);
    await expect(doctor).not.toContainText(d1Name);

    // Picked by hand, then a patient with a designation: the hand pick stays.
    await pickSearchOption(page, doctor, d2Name);
    await pickEditorPatient(page, dialog, p1.patientCode);
    await expect(doctor).toContainText(d2Name);
    await expect(doctor).not.toContainText(d1Name);

    await dialog.getByPlaceholder("Nội dung đặt lịch").fill(`Chỉ định tay ${run}`);
    const saved = page.waitForResponse((r) => new URL(r.url()).pathname === APPOINTMENTS && r.request().method() === "POST");
    await dialog.getByRole("button", { name: "Lưu" }).click();
    expect((await saved).status()).toBe(200);
    expect((await bookingsOf(page, branchId, p1.id)).map((b) => b.dentistId)).toEqual([d2.id]);
  });

  test("Tạo lịch hẹn: the designated doctor OFF that day stays named, Lưu is refused, another day clears it", async ({ page }) => {
    const offDay = shiftDays(clinicToday(), 9);
    await setDayOff(page, branchId, d1.id, offDay, OFF.FullDay);
    const posts = countBookingPosts(page);

    const dialog = await openPatientBooking(page, p1.id);
    const doctor = doctorFieldOf(dialog);
    await expect(doctor).toContainText(d1Name);
    await typeEditorDay(dialog, offDay);
    await expect(doctor).toContainText(d1Name);
    await expect(doctor).toContainText(OFF_MESSAGE);

    const clock = dialog.getByPlaceholder("HH:mm");
    await clock.fill("09:00");
    await clock.press("Enter");
    await dialog.getByPlaceholder("Nội dung đặt lịch").fill(`Chỉ định nghỉ ${run}`);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: OFF_MESSAGE })).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(posts()).toBe(0);

    // The next day the doctor works: no error, same doctor.
    await typeEditorDay(dialog, shiftDays(offDay, 1));
    await expect(doctor).not.toContainText(OFF_MESSAGE);
    await expect(doctor).toContainText(d1Name);

    // Back on the OFF day, another doctor clears it too.
    await typeEditorDay(dialog, offDay);
    await expect(doctor).toContainText(OFF_MESSAGE);
    await pickSearchOption(page, doctor, d2Name);
    await expect(doctor).not.toContainText(OFF_MESSAGE);
    expect(posts()).toBe(0);
  });

  test("Tạo tiếp nhận fills Bác sĩ điều trị, and refuses Lưu with the designated doctor OFF", async ({ page }) => {
    const offDay = shiftDays(clinicToday(), 10);
    await setDayOff(page, branchId, d1.id, offDay, OFF.FullDay);
    const posts = countBookingPosts(page);

    await page.goto("/reception");
    await page.getByRole("button", { name: "Tạo tiếp nhận" }).click();
    const dialog = page.getByRole("dialog", { name: "Tạo tiếp nhận" });
    await expect(dialog).toBeVisible();

    const patient = dialog.locator(".ant-select").nth(0);
    const doctor = dialog.locator(".ant-select").nth(1);
    await patient.click();
    await patient.locator("input").fill(p1.patientCode);
    const option = page.locator(".ant-select-dropdown:visible .ant-select-item-option").filter({ hasText: p1.patientCode });
    await expect(option.first()).toBeVisible({ timeout: 15_000 });
    await option.first().click();
    await expect(doctor).toContainText(d1Name);

    // Another patient with a designation swaps it; one with none empties it.
    await patient.click();
    await patient.locator("input").fill(p2.patientCode);
    await page.locator(".ant-select-dropdown:visible .ant-select-item-option").filter({ hasText: p2.patientCode }).first().click();
    await expect(doctor).toContainText(d2Name);
    await patient.click();
    await patient.locator("input").fill(p1.patientCode);
    await page.locator(".ant-select-dropdown:visible .ant-select-item-option").filter({ hasText: p1.patientCode }).first().click();
    await expect(doctor).toContainText(d1Name);

    const date = dialog.locator(".ant-picker input").first();
    await date.click({ position: { x: 6, y: 8 } });
    await date.pressSequentially(typed(offDay).replaceAll("/", ""));
    await date.press("Enter");
    await expect(date).toHaveValue(typed(offDay));
    await expect(doctor).toContainText(d1Name);
    await expect(dialog).toContainText(OFF_MESSAGE);

    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: OFF_MESSAGE })).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(posts()).toBe(0);
  });

  test("Ticket → Đặt lịch hẹn for a customer with a record opens with the designated doctor", async ({ page }) => {
    const patient = await call<{ phoneNumber: string }>(page, `${PATIENTS}/${p1.id}`, { branchId });
    const created = await ticketCall<{ ticket: { id: string; patientId: string | null } }>(
      page, "POST", TICKETS, { clinicBranchId: branchId, tagIds: [], fullName: `Khách chỉ định ${run}`, phone: patient.body.phoneNumber }, branchId,
    );
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    const ticket = created.body.ticket;
    try {
      expect(ticket.patientId).toBe(p1.id);
      await page.goto("/marketing/tickets");
      const list = page.waitForResponse((r) => r.url().includes(`${TICKETS}?`) && r.url().includes(patient.body.phoneNumber) && r.ok());
      await page.getByPlaceholder("Tìm theo mã, tên, số điện thoại").fill(patient.body.phoneNumber);
      await list;
      const row = page.locator("tbody tr.ant-table-row").filter({ hasText: patient.body.phoneNumber });
      await row.getByRole("button", { name: "Đặt lịch hẹn" }).click();
      const dialog = page.getByRole("dialog", { name: /Đặt lịch hẹn/ });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator(".ant-select")).toContainText(d1Name);
    } finally {
      await removeTicket(page, ticket.id);
    }
  });

  test("Tiếp nhận → Đổi lịch hẹn opens with the designated doctor, else the visit's own", async ({ page }) => {
    await page.goto("/reception");
    const visit = await bookVisitToday(page, branchId, 150, "e2e-chidinh", undefined, true, p1.id);
    let card = await cardOf(page, visit);
    await card.locator(".rc-col-actions").getByRole("button", { name: /Đổi lịch hẹn/ }).click();
    let panel = card.getByRole("region", { name: "Chọn lịch hẹn tiếp theo" });
    await expect(panel.locator(".fu-doctor-name")).toContainText(d1Name);

    // No designation: the visit's doctor, as before F-99.
    expect((await designate(page, branchId, p1.id, null)).status).toBe(200);
    const visitDoctor = await call<{ name: string }>(page, `/api/v1/app/staff/${visit.dentistId}`, { branchId });
    await page.reload();
    card = await cardOf(page, visit);
    await card.locator(".rc-col-actions").getByRole("button", { name: /Đổi lịch hẹn/ }).click();
    panel = card.getByRole("region", { name: "Chọn lịch hẹn tiếp theo" });
    await expect(panel.locator(".fu-doctor-name")).toContainText(visitDoctor.body.name);
  });

  test("a designated doctor since deleted is never filled in, and the card says so", async ({ page }) => {
    await deleteStaff(page, d1.id);
    gone.add(d1.id);
    const deleted = d1.id;

    await page.goto(`/patient/${p1.id}?tab=profile`);
    const picker = page.locator(".pd-designated-doctor-picker");
    await expect(picker).toContainText("Bác sĩ không còn hoạt động", { timeout: 15_000 });
    expect(await readDesignated(page, branchId, p1.id)).toBe(deleted);

    const dialog = await openPatientBooking(page, p1.id);
    await expect(dialog.getByPlaceholder("Nội dung đặt lịch")).toBeVisible();
    await expect(doctorFieldOf(dialog)).not.toContainText(d1Name);
    await expect(doctorFieldOf(dialog)).not.toContainText("Bác sĩ không còn hoạt động");
  });
});
