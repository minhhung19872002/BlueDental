import { expect, test, type Locator, type Page } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { call } from "./fixtures/laboApi";
import { createSlipViaApi } from "./fixtures/ledgerReceipt";
import { openStageDialog } from "./fixtures/stageDialog";

/**
 * Feature: LỊCH SỬ ĐIỀU TRỊ lists every service of the patient, on every slip
 * the user sees, and no longer narrows to the row picked above it (BA
 * 2026-12-07, R-1376). Columns: Dịch vụ & răng | Ngày | Nội dung điều trị |
 * Ghi chú | Hành động. Back-to-back công đoạn of one line share one service
 * cell (the name, no code); the same line comes back as a new run when another
 * line was worked in between. Ngày shows once over a day's rows with "N công
 * đoạn", and every row keeps its own jaw button in the Ngày cell.
 *
 * Real stack: the patient, its two slips and its công đoạn go through the real
 * API on the session the real login screen gave; nothing is intercepted.
 */

const BRANCH = "11111111-1111-1111-1111-111111111111";
const STAGES = "/api/v1/app/treatment-stages";

interface Line {
  id: string;
  serviceId: string;
  serviceName: string | null;
}

interface Fixture {
  patientId: string;
  slipA: string;
  slipB: string;
  lineA: Line;
  lineB: Line;
  /** Oldest first: A1 (line A), B1 (line B), A2, A3 (line A). */
  stages: { a1: string; b1: string; a2: string; a3: string };
}

/** The API answers a Partial body; a missing field fails the seed loudly. */
function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`${what} missing from the API answer`);
  return value;
}

async function lineOf(page: Page, slipId: string): Promise<Line> {
  const res = await call<{ services: Line[] }>(page, `/api/v1/app/patient-treatments/${slipId}`, { branchId: BRANCH });
  expect(res.status, res.text).toBe(200);
  return must(res.body.services?.[0], "slip line");
}

async function addStage(page: Page, patientId: string, slipId: string, line: Line, tooth: number, note: string, staffId: string) {
  const res = await call<{ id: string }>(page, STAGES, {
    method: "POST",
    branchId: BRANCH,
    json: {
      patientId,
      clinicBranchId: BRANCH,
      treatmentId: slipId,
      treatmentServiceId: line.id,
      serviceId: line.serviceId,
      name: line.serviceName || "e2e",
      note,
      staffId,
      teeth: [{ toothCode: tooth, selected: true, top: false, right: false, bottom: false, left: false, center: false }],
    },
  });
  expect(res.status, res.text).toBe(200);
  return must(res.body.id, "stage id");
}

/** "Tiếp tục công đoạn": the next visit on the same tooth carries on from the last one. */
async function continueStage(page: Page, fromId: string, note: string, staffId: string) {
  const res = await call<{ id: string }>(page, `${STAGES}/${fromId}/continue`, {
    method: "POST",
    branchId: BRANCH,
    json: { staffId, note, serviceItemIds: [] },
  });
  expect([200, 201], res.text).toContain(res.status);
  return must(res.body.id, "stage id");
}

/** A patient of its own with two one-line slips, worked A, B, A, A — newest first that is A A | B | A. */
async function seed(page: Page, suffix: string): Promise<Fixture> {
  await page.goto("/patient");
  await assertRealApiTraffic(page, "/api/v1/app/patients");

  const patient = await call<{ id: string }>(page, "/api/v1/app/patients", {
    method: "POST",
    branchId: BRANCH,
    json: { firstName: `Lịch sử ${suffix}`, lastName: "E2E", dateOfBirth: null, gender: "male", phoneNumber: `0377${suffix}` },
  });
  expect(patient.status, patient.text).toBe(200);
  const patientId = must(patient.body.id, "patient id");

  const slipA = (await createSlipViaApi(page, patientId, [46])).id;
  const slipB = (await createSlipViaApi(page, patientId, [36])).id;
  const lineA = await lineOf(page, slipA);
  const lineB = await lineOf(page, slipB);
  const staff = await call<{ items: { id: string }[] }>(page, "/api/v1/app/staff?MaxResultCount=1&Role=1", {
    branchId: BRANCH,
  });
  const staffId = must(staff.body.items?.[0], "staff").id;

  // One at a time: the history orders a day's rows by when they were written.
  // A2 and A3 carry on from the visit before them, so A1 and A2 are continued
  // rows and must stay listed.
  const a1 = await addStage(page, patientId, slipA, lineA, 46, `e2e A1 ${suffix}`, staffId);
  const b1 = await addStage(page, patientId, slipB, lineB, 36, `e2e B1 ${suffix}`, staffId);
  const a2 = await continueStage(page, a1, `e2e A2 ${suffix}`, staffId);
  const a3 = await continueStage(page, a2, `e2e A3 ${suffix}`, staffId);
  return { patientId, slipA, slipB, lineA, lineB, stages: { a1, b1, a2, a3 } };
}

const row = (panel: Locator, stageId: string) => panel.locator(`.pd-stage-histrow[data-stage-id="${stageId}"]`);

/** What every view of the history must read for this fixture. */
async function expectPatientWideHistory(panel: Locator, fx: Fixture): Promise<void> {
  const { a1, b1, a2, a3 } = fx.stages;
  await expect(panel.locator(".pd-stage-histhead > div")).toHaveText([
    "Dịch vụ & răng",
    "Ngày",
    "Nội dung điều trị",
    "Ghi chú",
    "Hành động",
  ]);
  // The header keeps its "N công đoạn" — of the whole patient now.
  await expect(panel.locator(".pd-stage-history > header > span")).toHaveText("4 công đoạn");

  // Three runs, newest first: A (A3, A2) | B (B1) | A (A1) — line A comes back
  // as its own run because B was worked in between.
  const runs = panel.locator(".pd-stage-histrun");
  await expect(runs).toHaveCount(3);
  expect(await runs.evaluateAll((all) => all.map((run) => run.getAttribute("data-line-id")))).toEqual([
    fx.lineA.id,
    fx.lineB.id,
    fx.lineA.id,
  ]);
  expect(
    await panel.locator(".pd-stage-histrow").evaluateAll((all) => all.map((one) => one.getAttribute("data-stage-id"))),
  ).toEqual([a3, a2, b1, a1]);
  // A1 and A2 were continued; they stay listed, marked as such.
  for (const id of [a2, a1]) await expect(row(panel, id)).toHaveAttribute("data-superseded", "true");
  for (const id of [a3, b1]) await expect(row(panel, id)).toHaveAttribute("data-superseded", "false");

  // The service name is written once per run, never per row, and without
  // its Danh mục code (owner 2026-12-07).
  await expect(panel.locator(".pd-stage-histservice")).toHaveCount(3);
  for (const [index, line] of [fx.lineA, fx.lineB, fx.lineA].entries()) {
    const head = runs.nth(index).locator(".pd-stage-histline");
    await expect(head).toHaveText(line.serviceName ?? "");
  }

  // Column widths as before R-1376: Ngày 190px, Dịch vụ & răng the 1fr share,
  // and every row lines up with the head.
  const heads = panel.locator(".pd-stage-histhead > div");
  const dateHead = await heads.nth(1).boundingBox();
  expect(Math.round(dateHead?.width ?? 0)).toBe(190);
  const [lineBox, dateCell, contentCell, contentHead] = await Promise.all([
    runs.first().locator(".pd-stage-histline").boundingBox(),
    row(panel, a3).locator(".pd-stage-histdate").boundingBox(),
    row(panel, a3).locator(":scope > div").nth(1).boundingBox(),
    heads.nth(2).boundingBox(),
  ]);
  const serviceHead = await heads.first().boundingBox();
  expect(Math.abs((lineBox?.width ?? 0) - (serviceHead?.width ?? -9))).toBeLessThan(1);
  expect(Math.abs((dateCell?.x ?? 0) - (dateHead?.x ?? -9))).toBeLessThan(1);
  expect(Math.abs((contentCell?.x ?? 0) - (contentHead?.x ?? -9))).toBeLessThan(1);

  // Ngày once over the day's rows, with its count; the second row has none.
  const first = runs.first();
  await expect(first.locator(".pd-stage-histdate b")).toHaveCount(1);
  await expect(row(first, a3).locator(".pd-stage-histdate small")).toHaveText("2 công đoạn");
  await expect(row(first, a2).locator(".pd-stage-histdate b")).toHaveCount(0);
  await expect(row(panel, b1).locator(".pd-stage-histdate small")).toHaveText("1 công đoạn");

  // One jaw button per day, under its date — a day of two công đoạn shows one
  // (BA 2026-12-07: "trong 1 ngày nhiều công đoạn hiển thị 1 cái thôi").
  const jaws = (id: string) => row(panel, id).getByRole("button", { name: "Xem sơ đồ răng" });
  for (const [id, count] of [[a3, 1], [a2, 0], [b1, 1], [a1, 1]] as const) {
    await expect(jaws(id)).toHaveCount(count);
  }
  await expect(first.getByRole("button", { name: "Xem sơ đồ răng" })).toHaveCount(1);
  // The day's chart holds both its công đoạn's teeth: A2 and A3 both work 46.
  await jaws(a3).click();
  const chart = panel.page().getByRole("dialog", { name: /^Sơ đồ răng – / });
  await expect(chart.locator(".tc-cell:not([data-done]):has(.tc-tooth--selected) .tc-tooth__num")).toHaveText(["46"]);
  await chart.locator(".ant-modal-footer").getByRole("button", { name: "Đóng" }).click();
  await expect(chart).toBeHidden();
}

test.describe("Lịch sử điều trị — mọi dịch vụ của bệnh nhân (R-1376)", () => {
  test("lists both slips' công đoạn in runs, keeps them when a row is picked, and edits another slip's row", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1700, height: 950 });
    await login(page);
    const suffix = runId();
    const fx = await seed(page, suffix);

    // ── Slip A's page lists slip B's công đoạn too ─────────────────────────
    const panel = await openStageDialog(page, { patientId: fx.patientId, planId: fx.slipA, branchId: BRANCH });
    await expectPatientWideHistory(panel, fx);

    // ── Picking slip A's row narrows the cards, not the history ────────────
    const picked = page.locator(`.pdt-table tr[data-row-key="${fx.lineA.id}"]`);
    await picked.locator(".pdt-service-name").click();
    await expect(picked).toHaveAttribute("aria-selected", "true");
    await expect(panel.locator(".pd-stage-histrow")).toHaveCount(4);
    await expect(row(panel, fx.stages.b1)).toBeVisible();

    // ── Slip B's row stays actionable from slip A's page: its Ghi chú is
    // written on B's công đoạn and survives a reload ───────────────────────
    const remark = `e2e ghi chú B ${suffix}`;
    const other = row(panel, fx.stages.b1);
    await other.getByRole("button", { name: "Sửa cột Ghi chú" }).click();
    await other.getByRole("textbox", { name: "Ghi chú" }).fill(remark);
    const saved = page.waitForResponse((res) => res.url().endsWith("/remark") && res.request().method() === "PUT");
    await other.getByRole("button", { name: "Lưu" }).click();
    const savedRes = await saved;
    expect(savedRes.status()).toBe(200);
    expect(savedRes.url()).toContain(fx.stages.b1);
    const readBack = await call<{ remark: string | null; treatmentId: string }>(page, `${STAGES}/${fx.stages.b1}`, {
      branchId: BRANCH,
    });
    expect(readBack.body.remark).toBe(remark);
    expect(readBack.body.treatmentId).toBe(fx.slipB);

    await page.reload();
    const again = await openStageDialog(page, { patientId: fx.patientId, planId: fx.slipA, branchId: BRANCH });
    await expect(row(again, fx.stages.b1).locator(".pd-stage-remarktext")).toHaveText(remark);

    // ── Slip B's page reads the same history ──────────────────────────────
    const fromB = await openStageDialog(page, { patientId: fx.patientId, planId: fx.slipB, branchId: BRANCH });
    await expectPatientWideHistory(fromB, fx);
  });

  test("the patient record's Chi tiết phiếu dialog lists every slip too", async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1700, height: 950 });
    await login(page);
    const fx = await seed(page, runId());

    await page.goto(`/patient/${fx.patientId}?branchId=${BRANCH}&tab=profile`);
    const table = page.locator(".pd-treatment-table");
    await expect(table.locator("tbody tr.ant-table-row").first()).toBeVisible({ timeout: 20_000 });
    await table.locator(".ant-table-content").evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    // Opened from slip B's line: the history still leads with slip A's run.
    await table.locator(`tbody tr[data-row-key^="${fx.lineB.id}"] .pd-tr-addstage`).first().click();
    const dialog = page.getByRole("dialog", { name: "Chi tiết phiếu" });
    await expect(dialog).toBeVisible();
    await expectPatientWideHistory(dialog, fx);
  });
});
