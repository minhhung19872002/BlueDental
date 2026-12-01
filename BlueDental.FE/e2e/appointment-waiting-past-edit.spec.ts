import { expect, test, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { call, clinicToday, createRunStaff, deleteStaff, type RunStaff } from "./fixtures/timekeepingStaff";
import { openShiftCovering } from "./fixtures/workShift";
import { openBlockEditor } from "./fixtures/calendarBlock";

/**
 * R-1354 (BA 2026-12-01): "Các khách với trạng thái đang chờ cho phép cập
 * nhật không bắt buộc quá khứ". A Khách đang chờ — checked in, not yet in the
 * chair — may keep a time that has passed while other fields change, and may
 * be moved to another past time. Every other booking (Đã hẹn, Trễ hẹn, Đang
 * khám, Đã huỷ…) still cannot be saved in the past, on the server and in the
 * Cập nhật lịch hẹn dialog alike.
 *
 * Real stack: the run's dentist, its shift and its bookings are written
 * through the real API; the dialog saves through the real PUT. Nothing is
 * intercepted.
 */

const APPOINTMENTS = "/api/v1/app/appointments";
const SLOT_IN_THE_PAST = "BlueDental:Appointment:0005";
const CHECKED_IN = 3;
const CANCELLED = 6;
const SLOT_MINUTES = 30;
const PAST_TOAST = "Không thể tạo lịch hẹn trong quá khứ";

interface Slot {
  start: string;
  end: string;
  /** The clinic wall clock of the start, as the dialog shows it. */
  time: string;
}

interface Visit {
  id: string;
  slotStart: string;
  slotEnd: string;
  status: number;
  chiefComplaint: string | null;
  startedAt: string | null;
}

/** A clinic-time (UTC+7) wall clock on `day` as an ISO instant. */
function at(day: string, time: string): string {
  return new Date(`${day}T${time}:00+07:00`).toISOString();
}

function slotAt(day: string, time: string): Slot {
  const start = at(day, time);
  return { start, end: new Date(Date.parse(start) + SLOT_MINUTES * 60_000).toISOString(), time };
}

/**
 * Today's half-hour slots the dialog's clock offers (07:00–22:30), less the
 * 12:00–13:00 break the board folds away (R-1005), split into those already
 * over and those still ahead.
 */
function todaysSlots(): { past: Slot[]; future: Slot[] } {
  const day = clinicToday();
  const now = Date.now();
  const all: Slot[] = [];
  for (let minutes = 7 * 60; minutes <= 22 * 60 + 30; minutes += SLOT_MINUTES) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    if (time >= "11:31" && time < "13:00") continue;
    all.push(slotAt(day, time));
  }
  return {
    past: all.filter((s) => Date.parse(s.end) <= now - 5 * 60_000),
    future: all.filter((s) => Date.parse(s.start) >= now + 10 * 60_000),
  };
}

async function openCalendarBranch(page: Page): Promise<string> {
  const request = page.waitForRequest(
    (r) => r.url().includes(APPOINTMENTS) && r.method() === "GET" && !!r.headers()["x-clinic-branch-id"],
  );
  await page.goto("/calendar");
  return (await request).headers()["x-clinic-branch-id"];
}

/** Books `dentistId` at `slot` with the first patient the server accepts then. */
async function book(page: Page, branchId: string, dentistId: string, slot: Slot, content: string): Promise<Visit> {
  const patients = await call<{ items: { id: string; patientCode: string | null }[] }>(
    page, `/api/v1/app/patients?MaxResultCount=50&ClinicBranchId=${branchId}`, { branchId },
  );
  let lastError: unknown;
  for (const patient of patients.body.items.filter((p) => p.patientCode)) {
    const res = await call<Visit>(page, APPOINTMENTS, {
      method: "POST",
      branchId,
      json: { patientId: patient.id, dentistId, branchId, slotStart: slot.start, slotEnd: slot.end, type: 2, chiefComplaint: content },
    });
    if (res.status === 200) return res.body;
    lastError = res.body.error;
  }
  throw new Error(`no booking could be made: ${JSON.stringify(lastError)}`);
}

async function step(page: Page, branchId: string, id: string, action: string): Promise<void> {
  const res = await call(page, `${APPOINTMENTS}/${id}/${action}`, { method: "POST", branchId, json: {} });
  expect(res.status, `${action}: ${JSON.stringify(res.body.error)}`).toBe(200);
}

async function read(page: Page, branchId: string, id: string): Promise<Visit> {
  const res = await call<Visit>(page, `${APPOINTMENTS}/${id}`, { branchId });
  expect(res.status).toBe(200);
  return res.body;
}

function expectSlot(visit: Visit, slot: Slot): void {
  expect(Date.parse(visit.slotStart), `slot start ${visit.slotStart}`).toBe(Date.parse(slot.start));
  expect(Date.parse(visit.slotEnd), `slot end ${visit.slotEnd}`).toBe(Date.parse(slot.end));
}

async function openDay(page: Page, day: string): Promise<void> {
  const loaded = page.waitForResponse((r) => r.url().includes(APPOINTMENTS) && r.url().includes(`date=${day}`) && r.ok());
  await page.goto(`/calendar?date=${day}`);
  await loaded;
  await expect(page.locator(".dtl-col").first()).toBeVisible();
}

test.describe("Lịch hẹn — Khách đang chờ được cập nhật giờ đã qua (R-1354)", () => {
  let branchId: string;
  let dentist: RunStaff;
  let dentistName: string;
  let past: Slot[];
  let future: Slot[];
  const bookings: string[] = [];

  /** PUT as the dialog sends it: the time, the dentist and the content, the status left out unless given. */
  async function save(page: Page, id: string, slot: Slot, content: string, extra: Record<string, unknown> = {}) {
    return call<Visit>(page, `${APPOINTMENTS}/${id}`, {
      method: "PUT",
      branchId,
      json: { slotStart: slot.start, slotEnd: slot.end, dentistId: dentist.id, chiefComplaint: content, ...extra },
    });
  }

  async function expectRefusedInThePast(page: Page, id: string, slot: Slot, content: string) {
    const res = await save(page, id, slot, content);
    expect(res.status, JSON.stringify(res.body)).not.toBe(200);
    expect(res.body.error?.code).toBe(SLOT_IN_THE_PAST);
  }

  /** A booking for later today, checked in: a Khách đang chờ. */
  async function waitingVisit(page: Page, content: string): Promise<Visit> {
    const visit = await book(page, branchId, dentist.id, future[0], content);
    bookings.push(visit.id);
    await step(page, branchId, visit.id, "check-in");
    return visit;
  }

  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    ({ past, future } = todaysSlots());
    test.skip(past.length < 2, "too early in the clinic day for two past slots the dialog offers");
    test.skip(future.length < 1, "too late in the clinic day to book a visit for later today");
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    branchId = await openCalendarBranch(page);
    const run = `${runId()}${test.info().workerIndex}`;
    dentistName = `BSChoQK${run}`;
    dentist = await createRunStaff(page, branchId, `wpe${run}`, { name: dentistName, isDentist: true });
    // A whole-day shift, so every slot of the day — past or ahead — is inside it.
    const today = clinicToday();
    const covered = await openShiftCovering(page, branchId, dentist.id, new Date(at(today, "07:00")), new Date(at(today, "23:00")));
    expect(covered, "the run's dentist should be on shift all day").toBe(true);
  });

  test.afterEach(async ({ page }) => {
    for (const id of bookings.splice(0)) await call(page, `${APPOINTMENTS}/${id}`, { method: "DELETE", branchId });
    if (dentist) await deleteStaff(page, dentist.id);
  });

  test("API: a waiting patient moves to a past time, keeps it through an edit, moves back and forth; the status stays waiting", async ({ page }) => {
    const [earlier, later] = past.slice(-2);
    const content = `e2e-cho-${runId()}`;
    const visit = await waitingVisit(page, content);

    // Moved to a time that has passed.
    const moved = await save(page, visit.id, earlier, content);
    expect(moved.status, JSON.stringify(moved.body.error)).toBe(200);
    let stored = await read(page, branchId, visit.id);
    expectSlot(stored, earlier);
    expect(stored.status).toBe(CHECKED_IN);

    // The past time kept while the content changes.
    const edited = `${content}-sua`;
    const kept = await save(page, visit.id, earlier, edited);
    expect(kept.status, JSON.stringify(kept.body.error)).toBe(200);
    stored = await read(page, branchId, visit.id);
    expectSlot(stored, earlier);
    expect(stored.chiefComplaint).toBe(edited);

    // The status the dialog sends for a waiting visit (its group, Đang khám) changes nothing.
    const sameGroup = await save(page, visit.id, later, edited, { status: 4 });
    expect(sameGroup.status, JSON.stringify(sameGroup.body.error)).toBe(200);
    stored = await read(page, branchId, visit.id);
    expectSlot(stored, later);
    expect(stored.status).toBe(CHECKED_IN);
    expect(stored.startedAt).toBeNull();

    // Ahead again, then back into the past.
    expect((await save(page, visit.id, future[0], edited)).status).toBe(200);
    expectSlot(await read(page, branchId, visit.id), future[0]);
    expect((await save(page, visit.id, earlier, edited)).status).toBe(200);
    expectSlot(await read(page, branchId, visit.id), earlier);
  });

  test("API: only while waiting — in the chair refused, back to waiting allowed, arrival undone refused, re-arrived allowed", async ({ page }) => {
    const [earlier, later] = past.slice(-2);
    const content = `e2e-cho-${runId()}`;
    const visit = await waitingVisit(page, content);
    expect((await save(page, visit.id, earlier, content)).status).toBe(200);

    // In the chair: not waiting any more, its past time cannot be saved — kept or moved.
    await step(page, branchId, visit.id, "start");
    await expectRefusedInThePast(page, visit.id, earlier, `${content}-1`);
    await expectRefusedInThePast(page, visit.id, later, content);
    let stored = await read(page, branchId, visit.id);
    expectSlot(stored, earlier);
    expect(stored.chiefComplaint).toBe(content);

    // "Đang khám" taken back: waiting again, so the past is allowed again.
    await step(page, branchId, visit.id, "undo-start");
    const again = await save(page, visit.id, later, `${content}-2`);
    expect(again.status, JSON.stringify(again.body.error)).toBe(200);
    expectSlot(await read(page, branchId, visit.id), later);

    // "Đã đến" taken back: an ordinary booking (Đã hẹn / Trễ hẹn), refused.
    await step(page, branchId, visit.id, "undo-check-in");
    await expectRefusedInThePast(page, visit.id, later, `${content}-3`);
    await expectRefusedInThePast(page, visit.id, earlier, content);

    // Arrived again (a late booking is still received): allowed once more.
    await step(page, branchId, visit.id, "check-in");
    const rearrived = await save(page, visit.id, earlier, `${content}-4`);
    expect(rearrived.status, JSON.stringify(rearrived.body.error)).toBe(200);
    stored = await read(page, branchId, visit.id);
    expectSlot(stored, earlier);
    expect(stored.chiefComplaint).toBe(`${content}-4`);
  });

  test("API: a waiting patient cancelled in the dialog at a past time is cancelled; once cancelled it is refused, the end must follow the start", async ({ page }) => {
    const [earlier] = past.slice(-2);
    const content = `e2e-cho-${runId()}`;
    const visit = await waitingVisit(page, content);
    expect((await save(page, visit.id, earlier, content)).status).toBe(200);

    // The end before the start is still refused for a waiting patient.
    const backwards = await call(page, `${APPOINTMENTS}/${visit.id}`, {
      method: "PUT",
      branchId,
      json: { slotStart: earlier.end, slotEnd: earlier.start, dentistId: dentist.id, chiefComplaint: content },
    });
    expect(backwards.status, JSON.stringify(backwards.body)).toBeGreaterThanOrEqual(400);
    expectSlot(await read(page, branchId, visit.id), earlier);

    // Đã huỷ chosen in the dialog, the past time sent back as it was.
    const cancelled = await save(page, visit.id, earlier, content, { status: CANCELLED, cancellationNote: "e2e R-1354" });
    expect(cancelled.status, JSON.stringify(cancelled.body.error)).toBe(200);
    expect((await read(page, branchId, visit.id)).status).toBe(CANCELLED);

    // Cancelled is not waiting: its past time is refused.
    await expectRefusedInThePast(page, visit.id, earlier, `${content}-x`);
  });

  test("UI: Cập nhật lịch hẹn saves a waiting patient's content at a past time, then moves it to another past time; both survive a reload", async ({ page }) => {
    const [earlier, later] = past.slice(-2);
    const id = runId();
    const content = `Chờ ${id}`;
    const visit = await waitingVisit(page, content);
    expect((await save(page, visit.id, earlier, content)).status).toBe(200);

    await openDay(page, clinicToday());
    const block = page.locator(".dtl-col").filter({ hasText: dentistName }).locator(".dtl-block");
    await expect(block).toHaveClass(/dtl-block--waiting/);

    // Only the content changes; the time stays in the past.
    await openBlockEditor(page, block);
    let edit = page.getByRole("dialog", { name: "Cập nhật lịch hẹn" });
    await expect(edit.getByPlaceholder("Nội dung đặt lịch")).toHaveValue(content);
    await expect(edit.getByPlaceholder("HH:mm")).toHaveValue(earlier.time);
    const updated = `Đã sửa ${id}`;
    await edit.getByPlaceholder("Nội dung đặt lịch").fill(updated);
    let put = page.waitForResponse((r) => r.url().includes(`${APPOINTMENTS}/${visit.id}`) && r.request().method() === "PUT");
    await edit.getByRole("button", { name: "Lưu" }).click();
    expect((await put).status()).toBe(200);
    await expect(edit).toBeHidden();
    await expect(page.getByText(PAST_TOAST)).toHaveCount(0);

    await page.reload();
    await expect(block).toHaveClass(/dtl-block--waiting/);
    await expect(block.locator(".dtl-block-note")).toHaveText(updated);
    let stored = await read(page, branchId, visit.id);
    expectSlot(stored, earlier);
    expect(stored.chiefComplaint).toBe(updated);

    // Moved to another time that has passed.
    await openBlockEditor(page, block);
    edit = page.getByRole("dialog", { name: "Cập nhật lịch hẹn" });
    await expect(edit.getByPlaceholder("Nội dung đặt lịch")).toHaveValue(updated);
    const clock = edit.getByPlaceholder("HH:mm");
    await clock.fill(later.time);
    await clock.press("Enter");
    await expect(clock).toHaveValue(later.time);
    put = page.waitForResponse((r) => r.url().includes(`${APPOINTMENTS}/${visit.id}`) && r.request().method() === "PUT");
    await edit.getByRole("button", { name: "Lưu" }).click();
    expect((await put).status()).toBe(200);
    await expect(edit).toBeHidden();

    await page.reload();
    stored = await read(page, branchId, visit.id);
    expectSlot(stored, later);
    expect(stored.status).toBe(CHECKED_IN);
    await expect(block).toHaveClass(/dtl-block--waiting/);
  });

  test("UI: not waiting — a booked visit moved into the past and a visit in the chair at a past time are stopped before any PUT", async ({ page }) => {
    const [earlier] = past.slice(-2);
    const id = runId();
    // Đã hẹn, still ahead.
    const booked = await book(page, branchId, dentist.id, future[0], `Hẹn ${id}`);
    bookings.push(booked.id);
    // In the chair, its time already over: put in the past while waiting, then started.
    const inChair = await book(page, branchId, dentist.id, future[future.length > 1 ? 1 : 0], `Khám ${id}`);
    bookings.push(inChair.id);
    await step(page, branchId, inChair.id, "check-in");
    expect((await save(page, inChair.id, earlier, `Khám ${id}`)).status).toBe(200);
    await step(page, branchId, inChair.id, "start");

    const puts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PUT" && r.url().includes(APPOINTMENTS)) puts.push(r.url());
    });
    await openDay(page, clinicToday());
    const column = page.locator(".dtl-col").filter({ hasText: dentistName });

    // The booked one, its time typed into the past.
    const bookedBlock = column.locator(".dtl-block").filter({ hasText: `Hẹn ${id}` });
    await expect(bookedBlock).toHaveClass(/dtl-block--booked/);
    await openBlockEditor(page, bookedBlock);
    let edit = page.getByRole("dialog", { name: "Cập nhật lịch hẹn" });
    await expect(edit.getByPlaceholder("Nội dung đặt lịch")).toHaveValue(`Hẹn ${id}`);
    const clock = edit.getByPlaceholder("HH:mm");
    await clock.fill(earlier.time);
    await clock.press("Enter");
    await expect(clock).toHaveValue(earlier.time);
    await edit.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(PAST_TOAST).first()).toBeVisible();
    await expect(edit).toBeVisible();
    await edit.getByRole("button", { name: "Đóng" }).click();
    await expect(edit).toBeHidden();

    // The one in the chair, saved as it is.
    const chairBlock = column.locator(".dtl-block").filter({ hasText: `Khám ${id}` });
    await expect(chairBlock).toHaveClass(/dtl-block--(inProgress|nearlyDone|overdue)/);
    await openBlockEditor(page, chairBlock);
    edit = page.getByRole("dialog", { name: "Cập nhật lịch hẹn" });
    await expect(edit.getByPlaceholder("Nội dung đặt lịch")).toHaveValue(`Khám ${id}`);
    await edit.getByPlaceholder("Nội dung đặt lịch").fill(`Khám sửa ${id}`);
    await edit.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(PAST_TOAST).first()).toBeVisible();
    await expect(edit).toBeVisible();

    expect(puts, "no PUT leaves the dialog").toEqual([]);
    expectSlot(await read(page, branchId, booked.id), future[0]);
    expect((await read(page, branchId, inChair.id)).chiefComplaint).toBe(`Khám ${id}`);
  });

  test("UI: a dialog opened while waiting, the visit started meanwhile — the past time is refused and the dialog stays open", async ({ page }) => {
    const [earlier] = past.slice(-2);
    const id = runId();
    const content = `Chờ ${id}`;
    const visit = await waitingVisit(page, content);
    expect((await save(page, visit.id, earlier, content)).status).toBe(200);

    await openDay(page, clinicToday());
    const block = page.locator(".dtl-col").filter({ hasText: dentistName }).locator(".dtl-block");
    await expect(block).toHaveClass(/dtl-block--waiting/);
    await openBlockEditor(page, block);
    const edit = page.getByRole("dialog", { name: "Cập nhật lịch hẹn" });
    await expect(edit.getByPlaceholder("Nội dung đặt lịch")).toHaveValue(content);

    // Reception seats the patient while the dialog is open.
    await step(page, branchId, visit.id, "start");

    // The board hears of the start (SignalR) and the dialog then refuses by
    // itself; should the news come late, the server refuses the PUT. Either
    // way nothing is saved and the dialog stays open.
    const answers: { status: number; code?: string }[] = [];
    page.on("response", async (r) => {
      if (r.request().method() !== "PUT" || !r.url().includes(`${APPOINTMENTS}/${visit.id}`)) return;
      const body = (await r.json().catch(() => ({}))) as { error?: { code?: string } };
      answers.push({ status: r.status(), code: body.error?.code });
    });
    await edit.getByPlaceholder("Nội dung đặt lịch").fill(`Muộn ${id}`);
    await edit.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(/Không thể (tạo lịch hẹn|đặt lịch) trong quá khứ/).first()).toBeVisible();
    await expect(edit).toBeVisible();
    for (const answer of answers) {
      expect(answer.status).not.toBe(200);
      expect(answer.code).toBe(SLOT_IN_THE_PAST);
    }
    const stored = await read(page, branchId, visit.id);
    expect(stored.chiefComplaint).toBe(content);
    expectSlot(stored, earlier);
  });
});
