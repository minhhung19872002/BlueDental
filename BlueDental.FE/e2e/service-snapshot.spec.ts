import { expect, test, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";

/**
 * R-1385 (owner 2026-12-12): a consultation line and a treatment-slip line keep
 * the service's name, ĐVT and mã as they were when the line was made. Danh mục
 * may rename the service, change its unit or delete it afterwards — the lines
 * already made do not follow; only lines made from then on read the new name.
 *
 * - a slip opened from a consultation takes the consultation's snapshot;
 * - "Chuyển đổi → Dịch vụ cũ" keeps the old line's snapshot,
 *   "Thay thế" takes the new service as Danh mục names it at that moment;
 * - a consultation not yet converted keeps the snapshot it was made with,
 *   also after it is edited.
 *
 * Real stack: real login, real API, real PostgreSQL — nothing is intercepted;
 * every check reads the server back after the change.
 */

const TAXONOMIES = "/api/v1/app/taxonomies";
const ENTRIES = "/api/v1/app/catalog-entries";
const PLANS = "/api/v1/app/patient-treatments";
const ADVISES = "/api/v1/app/patient-advises";
const BRANCH = "11111111-1111-1111-1111-111111111111";

interface Reply<T> {
  status: number;
  body: T & { error?: { code?: string; message?: string } };
}

async function call<T>(page: Page, method: string, url: string, body?: unknown): Promise<Reply<T>> {
  return page.evaluate(
    async ({ method, url, body, branch }) => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.substring("XSRF-TOKEN=".length);
      const init: RequestInit = {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": "vi",
          "X-Clinic-Branch-Id": branch,
          ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
        },
      };
      if (body !== undefined) init.body = JSON.stringify(body);
      const res = await fetch(url, init);
      const text = await res.text();
      return { status: res.status, body: (text ? JSON.parse(text) : {}) as never };
    },
    { method, url, body, branch: BRANCH },
  );
}

async function ok<T>(page: Page, method: string, url: string, body?: unknown): Promise<T> {
  const res = await call<T>(page, method, url, body);
  expect(res.status, `${method} ${url}: ${JSON.stringify(res.body)}`).toBe(200);
  return res.body;
}

interface Entry {
  id: string;
  name: string;
  code: string | null;
  unit: string | null;
}

interface Line {
  id: string;
  serviceId: string;
  serviceName: string | null;
  unit: string | null;
  serviceCode: string | null;
  status: number;
}

interface Slip {
  id: string;
  patientId: string;
  branchId: string;
  status: number;
  services: Line[];
}

interface Advise {
  id: string;
  serviceId: string;
  serviceName: string | null;
  serviceUnit: string | null;
  serviceCode: string | null;
  price: number;
}

/** What a line shows: name | ĐVT | mã. */
const shown = (name: string | null, unit: string | null, code: string | null) => `${name} | ${unit} | ${code}`;
const lineShows = (line: Line) => shown(line.serviceName, line.unit, line.serviceCode);
const adviseShows = (advise: Advise) => shown(advise.serviceName, advise.serviceUnit, advise.serviceCode);

const TOOTH = { toothCode: 16, selected: true, top: false, right: false, bottom: false, left: false, center: false };

async function readSlip(page: Page, slipId: string) {
  return ok<Slip>(page, "GET", `${PLANS}/${slipId}`);
}

function updateEntry(page: Page, taxonomyId: string, entry: Entry, name: string, unit: string, price: number) {
  return ok<Entry>(page, "PUT", `${ENTRIES}/${entry.id}`, {
    taxonomyId, name, unit, price, sortOrder: 0, isActive: true, isDeleted: false,
  });
}

test.describe("R-1385 — dòng tư vấn / phiếu điều trị giữ tên, ĐVT, mã dịch vụ lúc tạo", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/taxonomy/service");
  });

  test("renaming a service leaves the lines already made alone; new lines read the new name", async ({ page }) => {
    const id = runId();
    const group = await ok<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST Snapshot ${id}`, sortOrder: 0,
    });
    const taxonomyId = group.id;

    const oldName = `DUNG-TEST Trám snapshot ${id}`;
    const newName = `DUNG-TEST Trám đổi tên ${id}`;
    const created = await ok<Entry>(page, "POST", ENTRIES, { taxonomyId, name: oldName, unit: "Răng", price: 300000, sortOrder: 0 });
    expect(created.code, "the server draws a service code").toBeTruthy();
    const service = { ...created, unit: "Răng" };
    const replaceName = `DUNG-TEST Bọc sứ snapshot ${id}`;
    const replacement = await ok<Entry>(page, "POST", ENTRIES, { taxonomyId, name: replaceName, unit: "Răng", price: 300000, sortOrder: 0 });

    // ── Lines made while the service is called oldName ───────────────────────
    const slips = await ok<{ items: Slip[] }>(page, "GET", `${PLANS}?maxResultCount=300`);
    const open = slips.items.find((s) => s.branchId === BRANCH && s.status !== 5 && s.status !== 6);
    expect(open, "the demo clinic should have an open treatment slip").toBeTruthy();
    const patientId = open!.patientId;
    const staff = await ok<{ items: { id: string }[] }>(page, "GET", "/api/v1/app/staff?MaxResultCount=1");
    const staffId = staff.items[0].id;

    const addLine = (slipId: string, serviceId: string) =>
      call<Slip>(page, "POST", `${PLANS}/${slipId}/services`, {
        serviceId, price: 300000, quantity: 1, discountType: 0, discountValue: 0, status: 1, teeth: [TOOTH],
      });
    const offer = () =>
      ok<Advise>(page, "POST", ADVISES, {
        patientId, clinicBranchId: BRANCH, patientDiagnosisId: null, diagnosisId: null, serviceId: service.id,
        staffId, originalPrice: 300000, price: 300000, quantity: 1, discountType: 0, discountValue: 0, teeth: [TOOTH],
      });

    const before = (await readSlip(page, open!.id)).services.map((l) => l.id);
    const added = await addLine(open!.id, service.id);
    expect(added.status, JSON.stringify(added.body)).toBe(200);
    const soldLine = added.body.services.find((l) => l.serviceId === service.id && !before.includes(l.id))!;
    expect(lineShows(soldLine)).toBe(shown(oldName, "Răng", service.code));

    const pending = await offer(); // stays a consultation
    const accepted = await offer(); // opens a slip after the rename
    expect(adviseShows(pending)).toBe(shown(oldName, "Răng", service.code));
    await ok(page, "POST", `${ADVISES}/${accepted.id}/accept`);

    // ── Danh mục renames it and changes its ĐVT ─────────────────────────────
    const renamed = await updateEntry(page, taxonomyId, service, newName, "Hàm", 300000);
    expect(renamed.name).toBe(newName);
    expect(renamed.unit).toBe("Hàm");
    expect(renamed.code, "renaming keeps the service code").toBe(service.code);

    // The line and both consultations still show it as it was sold / offered.
    const afterRename = await readSlip(page, open!.id);
    expect(lineShows(afterRename.services.find((l) => l.id === soldLine.id)!)).toBe(shown(oldName, "Răng", service.code));
    expect(adviseShows(await ok<Advise>(page, "GET", `${ADVISES}/${pending.id}`))).toBe(shown(oldName, "Răng", service.code));
    expect(adviseShows(await ok<Advise>(page, "GET", `${ADVISES}/${accepted.id}`))).toBe(shown(oldName, "Răng", service.code));
    const listed = await ok<{ items: Advise[] }>(page, "GET", `${ADVISES}?patientId=${patientId}&clinicBranchId=${BRANCH}&maxResultCount=1000`);
    expect(adviseShows(listed.items.find((a) => a.id === pending.id)!)).toBe(shown(oldName, "Răng", service.code));

    // Editing the consultation keeps what it was offered as.
    const edited = await ok<Advise>(page, "PUT", `${ADVISES}/${pending.id}`, {
      price: 280000, quantity: 1, discountType: 0, discountValue: 0, adviseGroupId: null, sortOrder: 0, note: "R-1385 sửa",
    });
    expect(edited.price).toBe(280000);
    expect(adviseShows(edited)).toBe(shown(oldName, "Răng", service.code));

    // ── A slip opened from the consultation takes the consultation's snapshot ──
    const fromAdvise = await ok<Slip>(page, "POST", PLANS, {
      patientId, clinicBranchId: BRANCH, dentistId: staffId, discountType: 0, discountValue: 0,
      voucherIds: [], adviseIds: [accepted.id],
    });
    const consulted = fromAdvise.services.find((l) => l.serviceId === service.id)!;
    expect(lineShows(consulted)).toBe(shown(oldName, "Răng", service.code));

    // ── A line added now reads the new name ──────────────────────────────────
    const fresh = await addLine(fromAdvise.id, service.id);
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    const freshLine = fresh.body.services.find((l) => l.serviceId === service.id && l.id !== consulted.id)!;
    expect(lineShows(freshLine)).toBe(shown(newName, "Hàm", service.code));

    // ── Chuyển đổi → Dịch vụ cũ keeps the old line's snapshot ──────────────
    const convert = (lineId: string, conversionType: 1 | 2, serviceId: string | null) =>
      ok<Slip>(page, "POST", `${PLANS}/${fromAdvise.id}/services/${lineId}/convert`, {
        conversionType, serviceId, paymentAmount: null, differenceHandling: null, note: "R-1385 chuyển đổi",
        teeth: [TOOTH], diagnoserStaffId: staffId, secondDiagnoserStaffId: null,
        consultantStaffId: staffId, secondConsultantStaffId: null,
      });
    const kept = await convert(consulted.id, 2, null);
    const keptLine = kept.services.find((l) => l.serviceId === service.id && ![consulted.id, freshLine.id].includes(l.id))!;
    expect(keptLine, "Dịch vụ cũ opens a new line on the same service").toBeTruthy();
    expect(lineShows(keptLine)).toBe(shown(oldName, "Răng", service.code));
    // The line it replaced keeps its name too.
    expect(lineShows(kept.services.find((l) => l.id === consulted.id)!)).toBe(shown(oldName, "Răng", service.code));

    // ── Thay thế takes the new service as Danh mục names it now ─────────────
    const replaced = await convert(freshLine.id, 1, replacement.id);
    const replacedLine = replaced.services.find((l) => l.serviceId === replacement.id)!;
    expect(lineShows(replacedLine)).toBe(shown(replaceName, "Răng", replacement.code));

    // …and a later rename of that service leaves it alone as well.
    await updateEntry(page, taxonomyId, { ...replacement, unit: "Răng" }, `${replaceName} mới`, "Cái", 300000);
    const afterSecondRename = await readSlip(page, fromAdvise.id);
    expect(lineShows(afterSecondRename.services.find((l) => l.id === replacedLine.id)!)).toBe(
      shown(replaceName, "Răng", replacement.code),
    );

    // ── Deleting the service leaves every snapshot where it was ─────────────
    const gone = await call(page, "DELETE", `${ENTRIES}/${service.id}`);
    expect(gone.status, JSON.stringify(gone.body)).toBeLessThan(300);
    const afterDelete = await readSlip(page, fromAdvise.id);
    expect(lineShows(afterDelete.services.find((l) => l.id === keptLine.id)!)).toBe(shown(oldName, "Răng", service.code));
    expect(lineShows(afterDelete.services.find((l) => l.id === freshLine.id)!)).toBe(shown(newName, "Hàm", service.code));
    expect(adviseShows(await ok<Advise>(page, "GET", `${ADVISES}/${pending.id}`))).toBe(shown(oldName, "Răng", service.code));

    // ── The slip page shows the sold names, after a reload ──────────────────
    await page.goto(`/patient/${patientId}/treatment-plan/${fromAdvise.id}`);
    await page.reload();
    const rows = page.locator(".pdt-table tbody tr.ant-table-row");
    await expect(rows.filter({ hasText: oldName }).first()).toBeVisible();
    await expect(rows.filter({ hasText: newName })).toHaveCount(1);
    await expect(rows.filter({ hasText: replaceName }).first()).toBeVisible();
    await expect(rows.filter({ hasText: `${replaceName} mới` })).toHaveCount(0);
  });
});
