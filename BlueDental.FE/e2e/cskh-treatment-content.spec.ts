import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import * as XLSX from "xlsx";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { openShiftCovering } from "./fixtures/workShift";

/**
 * Feature: CSKH › "Nội dung điều trị" column (BA 2026-12-14, R-1388).
 *
 * - Sau điều trị, Nhắc lịch hẹn, Hẹn lại - Chưa chốt ngày, Không làm dịch vụ,
 *   Đặt lịch không đến and Lịch hẹn hủy gain the column right after
 *   "Bác sĩ điều trị", in the board and in Xuất Excel.
 * - Sau điều trị shows the "Nội dung điều trị" of the công đoạn the task is
 *   about; the appointment tabs show the patient's last treatment day up to
 *   the row's date. A patient never treated shows "—".
 * - Read-only, "- " lines like LỊCH SỬ ĐIỀU TRỊ; three lines in the cell, all
 *   of them on hover.
 *
 * Real stack: real login, real API, real PostgreSQL — nothing is intercepted.
 */

const BRANCH = "11111111-1111-1111-1111-111111111111";
const CARE = "/api/v1/app/care-records";
const AFTER_TREATMENT = 1;
const REMINDER = 3;

interface Line {
  patientId: string;
  planId: string;
  lineId: string;
  serviceId: string;
  serviceName: string;
}

interface CareRow {
  id: string;
  patientCode: string;
  appointmentId: string | null;
  stageIds: string[];
  treatmentContent: string[];
}

function localIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** One API call from inside the page, with the session and the branch header. */
async function call(
  page: Page,
  method: string,
  url: string,
  body?: unknown,
): Promise<{ status: number; json: unknown; text: string }> {
  return page.evaluate(
    async ({ method, url, body, branch }) => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.substring("XSRF-TOKEN=".length);
      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Clinic-Branch-Id": branch,
          ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { status: res.status, json, text };
    },
    { method, url, body, branch: BRANCH },
  );
}

/** A fresh service line on an open slip of branch 1, so the test owns its teeth. */
async function freshLine(page: Page): Promise<Line> {
  const slips = (await call(page, "GET", "/api/v1/app/patient-treatments?maxResultCount=300")).json as {
    items: {
      id: string;
      patientId: string;
      branchId: string;
      status: number;
      services: { id: string; serviceId: string; serviceName: string | null; warrantyDays: number }[];
    }[];
  };
  // 5 = Completed, 6 = Cancelled: a closed slip takes no new line.
  const slip = slips.items.find((s) => s.branchId === BRANCH && s.status !== 5 && s.status !== 6);
  const serviceId = slips.items.flatMap((s) => s.services).find((l) => l.warrantyDays <= 0)?.serviceId;
  expect(slip && serviceId, "the demo clinic should have an open slip in branch 1").toBeTruthy();

  const known = new Set(slip!.services.map((l) => l.id));
  const res = await call(page, "POST", `/api/v1/app/patient-treatments/${slip!.id}/services`, {
    serviceId,
    price: 100000,
    quantity: 1,
    discountType: 0,
    discountValue: 0,
    status: 1,
    teeth: [{ toothCode: 11, selected: true, top: false, right: false, bottom: false, left: false, center: false }],
  });
  expect(res.status, res.text).toBe(200);
  const updated = res.json as { services: { id: string; serviceId: string; serviceName: string | null }[] };
  const line = updated.services.find((l) => !known.has(l.id))!;
  return {
    patientId: slip!.patientId,
    planId: slip!.id,
    lineId: line.id,
    serviceId: line.serviceId,
    serviceName: line.serviceName ?? "",
  };
}

async function staffId(page: Page): Promise<string> {
  const res = await call(page, "GET", "/api/v1/app/staff?MaxResultCount=1&Role=1");
  return (res.json as { items: { id: string }[] }).items[0].id;
}

/** A công đoạn written today with `note` as its Nội dung điều trị. */
async function writeStage(page: Page, line: Line, note: string): Promise<string> {
  const res = await call(page, "POST", "/api/v1/app/treatment-stages", {
    patientId: line.patientId,
    clinicBranchId: BRANCH,
    treatmentId: line.planId,
    treatmentServiceId: line.lineId,
    serviceId: line.serviceId,
    name: line.serviceName || "e2e",
    note,
    staffId: await staffId(page),
    teeth: [{ toothCode: 11, selected: true, top: false, right: false, bottom: false, left: false, center: false }],
  });
  expect(res.status, res.text).toBe(200);
  return (res.json as { id: string }).id;
}

async function newPatient(page: Page): Promise<{ id: string; name: string }> {
  const suffix = runId() + String(Math.floor(Math.random() * 90 + 10));
  const firstName = `NDĐT ${suffix}`;
  const res = await call(page, "POST", "/api/v1/app/patients", {
    firstName,
    lastName: "E2E",
    dateOfBirth: null,
    gender: "female",
    phoneNumber: `09${suffix.padStart(8, "0").slice(-8)}`,
  });
  expect(res.status, res.text).toBe(200);
  return { id: (res.json as { id: string }).id, name: `E2E ${firstName}` };
}

/** Books the patient at `start` with the first dentist free then. */
async function book(page: Page, patientId: string, start: Date): Promise<string> {
  const staff = (await call(page, "GET", "/api/v1/app/staff?MaxResultCount=20")).json as { items: { id: string }[] };
  const end = new Date(start.getTime() + 30 * 60_000);
  for (const dentist of staff.items) {
    if (!(await openShiftCovering(page, BRANCH, dentist.id, start, end))) continue;
    const res = await call(page, "POST", "/api/v1/app/appointments", {
      patientId,
      dentistId: dentist.id,
      branchId: BRANCH,
      slotStart: start.toISOString(),
      slotEnd: end.toISOString(),
      type: 2,
      chiefComplaint: `e2e nội dung điều trị ${runId()}`,
    });
    if (res.status === 200) return (res.json as { id: string }).id;
  }
  throw new Error("no dentist could take the e2e booking");
}

/** The patient's care rows of one type on one clinic day. */
async function rowsOn(page: Page, type: number, patientId: string, day: Date): Promise<CareRow[]> {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()).toISOString();
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999).toISOString();
  const res = await call(
    page,
    "GET",
    `${CARE}?type=${type}&branchId=${BRANCH}&patientId=${patientId}` +
      `&fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}&maxResultCount=50`,
  );
  expect(res.status, res.text).toBe(200);
  return (res.json as { items: CareRow[] }).items;
}

/** The care board on one tab and day, searched down to one patient. */
async function openBoard(page: Page, tab: string, query: string, day: Date): Promise<void> {
  await page.goto(`/cskh-grouping?tab=care&page=${tab}&care_dateMode=day&care_date=${localIsoDate(day)}`);
  await assertRealApiTraffic(page, `${CARE}/stats`);
  const listed = page.waitForResponse(
    (res) => res.url().includes(`${CARE}?`) && res.url().includes("filter=") && res.request().method() === "GET",
  );
  await page.getByRole("textbox", { name: "Tìm kiếm" }).fill(query);
  await listed;
}

/** The column comes right after Bác sĩ điều trị. */
async function expectColumnAfterDoctor(page: Page): Promise<number> {
  const headers = (await page.locator(".cskh-table thead th").allInnerTexts()).map((h) => h.trim());
  const doctor = headers.indexOf("Bác sĩ điều trị");
  expect(doctor, headers.join(" | ")).toBeGreaterThanOrEqual(0);
  expect(headers[doctor + 1]).toBe("Nội dung điều trị");
  return doctor + 1;
}

/** Xuất Excel on the open board: the first sheet's rows. */
async function exportBoard(page: Page): Promise<string[][]> {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất Excel" }).click();
  const file = await download;
  const workbook = XLSX.read(readFileSync(await file.path()), { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: true, defval: "" });
}

test.describe("CSKH › Nội dung điều trị", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(150_000);
    await login(page);
    await page.goto("/patient");
    await assertRealApiTraffic(page, "/api/v1/app/patients");
  });

  test("Sau điều trị shows the công đoạn's lines, all on hover, and exports them", async ({ page }) => {
    const line = await freshLine(page);
    const tag = runId();
    const lines = [`Lấy cao răng ${tag}`, "Trám 36 mặt nhai", "Đánh bóng", "Hẹn tái khám 6 tháng"];
    // Typed bullets and blank lines read the same as plain lines.
    const stage = await writeStage(page, line, `- ${lines[0]}\n${lines[1]}\n\n• ${lines[2]}\n- ${lines[3]}`);

    // Today's task, opened by Hoàn thành and about this công đoạn only.
    for (const old of await rowsOn(page, AFTER_TREATMENT, line.patientId, new Date())) {
      const res = await call(page, "DELETE", `${CARE}/${old.id}`);
      expect(res.status, res.text).toBeLessThan(300);
    }
    const done = await call(page, "POST", `/api/v1/app/treatment-stages/${stage}/complete`);
    expect(done.status, done.text).toBe(200);
    const [task] = await rowsOn(page, AFTER_TREATMENT, line.patientId, new Date());
    expect(task.stageIds).toEqual([stage]);
    expect(task.treatmentContent).toEqual(lines);

    await openBoard(page, "after-treatment", task.patientCode, new Date());
    const row = page.locator(`.cskh-table tbody tr[data-row-key="${task.id}"]`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    const column = await expectColumnAfterDoctor(page);
    const cell = row.locator("td").nth(column).getByTestId("cskh-treatment-content");
    await expect(cell.locator("li")).toHaveText(lines);
    // Three lines fit; the fourth is cut off in the cell…
    const clipped = await cell.evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(clipped).toBe(true);
    // …and read in full on hover.
    await cell.hover();
    await expect(page.locator(".ant-tooltip:visible li")).toHaveText(lines);

    // Persisted: a reload reads the same lines.
    await page.reload();
    await page.getByRole("textbox", { name: "Tìm kiếm" }).fill(task.patientCode);
    await expect(row.locator("td").nth(column).locator("li")).toHaveText(lines, { timeout: 15_000 });

    const sheet = await exportBoard(page);
    const header = sheet[0];
    const at = header.indexOf("Nội dung điều trị");
    expect(at, header.join(" | ")).toBe(header.indexOf("Bác sĩ điều trị") + 1);
    const exported = sheet.find((r) => r.includes(task.patientCode));
    // Excel keeps a cell's line breaks as \r\n.
    expect(String(exported?.[at]).replace(/\r\n/g, "\n")).toBe(lines.map((l) => `- ${l}`).join("\n"));
  });

  test("Nhắc lịch hẹn shows the last treatment day, and a patient never treated shows —", async ({ page }) => {
    const line = await freshLine(page);
    const note = `Nhổ răng 48 ${runId()}`;
    await writeStage(page, line, `- ${note}`);

    const start = new Date(Date.now() + 24 * 3600_000);
    start.setHours(10, Math.floor(Math.random() * 4) * 15, 0, 0);
    const treated = await book(page, line.patientId, start);
    const fresh = await newPatient(page);
    await book(page, fresh.id, start);

    const treatedRow = (await rowsOn(page, REMINDER, line.patientId, start)).find((r) => r.appointmentId === treated);
    expect(treatedRow, "the booking is reminded").toBeTruthy();
    // The last treatment day is today: our công đoạn with whatever else was written today.
    expect(treatedRow!.treatmentContent).toContain(note);
    const [freshRow] = await rowsOn(page, REMINDER, fresh.id, start);
    expect(freshRow.treatmentContent).toEqual([]);

    await openBoard(page, "remind-appointment", treatedRow!.patientCode, start);
    const row = page.locator(`.cskh-table tbody tr[data-row-key="${treatedRow!.id}"]`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    const column = await expectColumnAfterDoctor(page);
    await expect(row.locator("td").nth(column).locator("li").filter({ hasText: note })).toHaveCount(1);

    await openBoard(page, "remind-appointment", fresh.name, start);
    const freshTr = page.locator(`.cskh-table tbody tr[data-row-key="${freshRow.id}"]`);
    await expect(freshTr).toBeVisible({ timeout: 15_000 });
    await expect(freshTr.locator("td").nth(column)).toHaveText("—");
  });

  test("tabs outside the six keep their columns", async ({ page }) => {
    for (const tab of ["birthday", "periodic", "special", "complaint"]) {
      await page.goto(`/cskh-grouping?tab=care&page=${tab}`);
      await assertRealApiTraffic(page, `${CARE}/stats`);
      await expect(page.locator(".cskh-table thead th").first()).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Nội dung điều trị" })).toHaveCount(0);
    }
  });
});
