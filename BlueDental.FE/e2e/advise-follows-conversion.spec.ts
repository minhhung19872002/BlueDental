import { expect, test, type Page } from "@playwright/test";
import { BRANCH2_USER, login, runId } from "./fixtures/auth";

/**
 * R-1399 (BA 2026-12-29): a consulting line (Phiếu tư vấn) that was pulled into
 * a treatment slip follows "Chuyển đổi dịch vụ" on that slip — service, price,
 * discount and teeth — instead of keeping the wrong figures it was offered
 * with. It stays locked (Converted): the bin on Chẩn đoán & Tư vấn is greyed
 * out and says why, and the server still refuses to delete it. Deleting the
 * converted-in line from the slip hands the consulting line back (Accepted),
 * free for the next slip.
 *
 * Real stack: real login, real API, real PostgreSQL — nothing is intercepted;
 * every check reads the server back after the change.
 */

const TAXONOMIES = "/api/v1/app/taxonomies";
const ENTRIES = "/api/v1/app/catalog-entries";
const PLANS = "/api/v1/app/patient-treatments";
const ADVISES = "/api/v1/app/patient-advises";
const BRANCH = "11111111-1111-1111-1111-111111111111";
const ADVISE_ACCEPTED = 2;
const ADVISE_CONVERTED = 3;
const LINE_REPLACED = 5;
const REPLACE = 1;
const KEEP_SERVICE = 2;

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

interface Tooth {
  toothCode: number;
  selected: boolean;
}

interface Line {
  id: string;
  serviceId: string;
  sourceAdviseId: string | null;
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
  code: string;
  serviceId: string;
  serviceName: string | null;
  price: number;
  quantity: number;
  discountValue: number;
  effectiveAmount: number;
  status: number;
  treatmentPlanId: string | null;
  teeth: Tooth[];
}

const tooth = (toothCode: number) => ({
  toothCode, selected: true, top: false, right: false, bottom: false, left: false, center: false,
});
const teethOf = (advise: Advise) => advise.teeth.map((t) => t.toothCode).sort((a, b) => a - b);

test.describe("R-1399 — dòng tư vấn cập nhật theo Chuyển đổi dịch vụ", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await login(page);
    await page.goto("/taxonomy/service");
  });

  test("the consulting line takes the converted service, stays locked, and is handed back when that line is deleted", async ({ page, browser }) => {
    const id = runId();
    const group = await ok<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST R1399 ${id}`, sortOrder: 0,
    });
    const entry = (name: string, price: number) =>
      ok<{ id: string; name: string }>(page, "POST", ENTRIES, {
        taxonomyId: group.id, name, unit: "Răng", price, sortOrder: 0,
      });
    const wrong = await entry(`DUNG-TEST Tư vấn sai ${id}`, 1_000_000);
    const right = await entry(`DUNG-TEST Chuyển đúng ${id}`, 3_000_000);

    const slips = await ok<{ items: Slip[] }>(page, "GET", `${PLANS}?maxResultCount=300`);
    const open = slips.items.find((s) => s.branchId === BRANCH && s.status !== 5 && s.status !== 6);
    expect(open, "the demo clinic should have a patient with a treatment slip").toBeTruthy();
    const patientId = open!.patientId;
    const staff = await ok<{ items: { id: string }[] }>(page, "GET", "/api/v1/app/staff?MaxResultCount=1");
    const staffId = staff.items[0].id;

    // ── Tư vấn "sai" → Thêm vào điều trị ───────────────────────────────────
    const offered = await ok<Advise>(page, "POST", ADVISES, {
      patientId, clinicBranchId: BRANCH, patientDiagnosisId: null, diagnosisId: null, serviceId: wrong.id,
      staffId, originalPrice: 1_000_000, price: 1_000_000, quantity: 1, discountType: 0, discountValue: 0,
      teeth: [tooth(16)],
    });
    await ok(page, "POST", `${ADVISES}/${offered.id}/accept`);
    const slip = await ok<Slip>(page, "POST", PLANS, {
      patientId, clinicBranchId: BRANCH, dentistId: staffId, discountType: 0, discountValue: 0,
      voucherIds: [], adviseIds: [offered.id],
    });
    const first = slip.services.find((l) => l.sourceAdviseId === offered.id)!;
    expect(first.serviceId).toBe(wrong.id);

    const convert = (lineId: string, body: Record<string, unknown>, as = page) =>
      call<Slip>(as, "POST", `${PLANS}/${slip.id}/services/${lineId}/convert`, {
        serviceId: null, paymentAmount: null, differenceHandling: null, note: `R-1399 ${id}`,
        diagnoserStaffId: staffId, secondDiagnoserStaffId: null,
        consultantStaffId: staffId, secondConsultantStaffId: null, ...body,
      });
    const toRight = { conversionType: REPLACE, serviceId: right.id, paymentAmount: 5_500_000, teeth: [tooth(11), tooth(21)] };

    // ── A branch-2 account cannot convert it, and the consulting line is untouched ──
    const elsewhere = await browser.newContext();
    try {
      const other = await elsewhere.newPage();
      await login(other, BRANCH2_USER);
      const foreign = await convert(first.id, toRight, other);
      expect(foreign.status, JSON.stringify(foreign.body)).toBe(403);
    } finally {
      await elsewhere.close();
    }
    expect((await ok<Advise>(page, "GET", `${ADVISES}/${offered.id}`)).serviceId).toBe(wrong.id);

    // ── Chuyển đổi → Thay thế: the consulting line follows ──────────────────
    const converted = await convert(first.id, toRight);
    expect(converted.status, JSON.stringify(converted.body)).toBe(200);
    const second = converted.body.services.find((l) => l.serviceId === right.id)!;
    expect(second.sourceAdviseId, "the new line answers the consulting line").toBe(offered.id);
    const closed = converted.body.services.find((l) => l.id === first.id)!;
    expect(closed.status).toBe(LINE_REPLACED);
    expect(closed.sourceAdviseId, "the closed line keeps it for its history").toBe(offered.id);

    let advise = await ok<Advise>(page, "GET", `${ADVISES}/${offered.id}`);
    expect(advise.status).toBe(ADVISE_CONVERTED);
    expect(advise.treatmentPlanId).toBe(slip.id);
    expect(advise.code, "the consulting line keeps its own number").toBe(offered.code);
    expect(advise.serviceId).toBe(right.id);
    expect(advise.serviceName).toBe(right.name);
    expect(advise.price).toBe(3_000_000);
    expect(advise.quantity).toBe(2);
    expect(advise.discountValue).toBe(500_000);
    expect(advise.effectiveAmount).toBe(5_500_000);
    expect(teethOf(advise)).toEqual([11, 21]);

    // ── Chuyển đổi again (Dịch vụ cũ, one tooth): it follows to the last line ──
    const again = await convert(second.id, { conversionType: KEEP_SERVICE, teeth: [tooth(11)] });
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    const third = again.body.services.find((l) => l.serviceId === right.id && l.status !== LINE_REPLACED)!;
    expect(third.sourceAdviseId).toBe(offered.id);
    advise = await ok<Advise>(page, "GET", `${ADVISES}/${offered.id}`);
    expect(advise.serviceId).toBe(right.id);
    expect(advise.quantity).toBe(1);
    expect(advise.effectiveAmount).toBe(3_000_000);
    expect(teethOf(advise)).toEqual([11]);

    // ── Still the slip's line: the server refuses to delete it ─────────────
    expect((await call(page, "DELETE", `${ADVISES}/${offered.id}`)).status).toBe(422);

    // ── Chẩn đoán & Tư vấn shows the converted figures, the bin says why ────
    await page.goto(`/patient/${patientId}?branchId=${BRANCH}&tab=consulting`);
    await page.reload();
    const row = page.locator(".pd-advise-table tbody tr.ant-table-row", { hasText: right.name });
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(row).toContainText("3.000.000");
    await expect(page.locator(".pd-advise-table tbody tr.ant-table-row", { hasText: wrong.name })).toHaveCount(0);
    const bin = row.getByRole("button", { name: "Xoá dịch vụ tư vấn" });
    await expect(bin).toBeDisabled();
    await bin.locator("..").hover();
    await expect(page.getByRole("tooltip")).toContainText("Dịch vụ đã nằm trong phiếu điều trị");

    // ── Deleting the converted-in line hands the consulting line back ──────
    await ok(page, "DELETE", `${PLANS}/${slip.id}/services/${third.id}`);
    advise = await ok<Advise>(page, "GET", `${ADVISES}/${offered.id}`);
    expect(advise.status).toBe(ADVISE_ACCEPTED);
    expect(advise.treatmentPlanId).toBeNull();
    // …priced as it was last converted, ready for the next slip.
    const next = await ok<Slip>(page, "POST", PLANS, {
      patientId, clinicBranchId: BRANCH, dentistId: staffId, discountType: 0, discountValue: 0,
      voucherIds: [], adviseIds: [offered.id],
    });
    const pulled = next.services.find((l) => l.sourceAdviseId === offered.id);
    expect(pulled?.serviceId).toBe(right.id);
    expect((await ok<Advise>(page, "GET", `${ADVISES}/${offered.id}`)).treatmentPlanId).toBe(next.id);

    await page.reload();
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(row.getByRole("button", { name: "Xoá dịch vụ tư vấn" })).toBeDisabled();
  });
});
