import { expect, test, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";

/**
 * BA 2026-12-11 (replaces bug list 2026-10-06 #11 / R-749's refusal): a service
 * a treatment slip or a consultation already uses may be deleted too — "xoá
 * cho không chọn dịch vụ này lần sau nữa". Whichever door the delete comes
 * through (the bin icon or the dialog's "Đã xoá" status), the row leaves the
 * table (BA 2026-12-21, it used to stay struck through), no picker offers it again and the server refuses it on a new
 * consultation or slip line, while the slips that already hold it keep its name.
 *
 * BA rule (R-771): a service that only sits in combos may be deleted, but the
 * confirmation names those combos first; the delete takes it out of them (the
 * combo price drops by its row), and the deleter and the time are kept. A
 * combo the service is the only part of refuses the delete (Catalogs:0034).
 *
 * Real stack: real login, real API, real PostgreSQL — nothing is intercepted;
 * every "nothing was saved" check is a separate read after a reload.
 */

const TAXONOMIES = "/api/v1/app/taxonomies";
const ENTRIES = "/api/v1/app/catalog-entries";
const BRANCH = "11111111-1111-1111-1111-111111111111";
const NOT_IN_CATALOG_CODE = "BlueDental:Catalogs:0013";
const IN_USE_MESSAGE = "Dịch vụ đang được sử dụng, không thể xóa";
const LAST_PART_CODE = "BlueDental:Catalogs:0034";
const IN_COMBOS = (names: string) =>
  `Dịch vụ đang được sử dụng trong combo: ${names}. Nếu xoá, dịch vụ sẽ bị gỡ khỏi các combo này và giá combo giảm theo.`;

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

interface Entry {
  id: string;
  name: string;
  code: string | null;
  isDeleted: boolean;
}

interface ListedEntry extends Entry {
  price: number | null;
  deleterId: string | null;
  deletionTime: string | null;
  comboItems: { componentEntryId: string; componentName: string | null; quantity: number; unitPrice: number }[];
}

/** One entry as the list reads it — deleted rows included. */
async function listed(page: Page, taxonomyId: string, id: string) {
  const res = await call<{ items: ListedEntry[] }>(
    page, "GET", `${ENTRIES}?group=care_service&clinicBranchId=${BRANCH}&taxonomyId=${taxonomyId}&maxResultCount=100`,
  );
  const entry = res.body.items.find((e) => e.id === id);
  expect(entry, "the entry should still be listed").toBeTruthy();
  return entry!;
}

/** Read through the list, which — unlike GET by id — still carries a soft-deleted service. */
async function isDeleted(page: Page, taxonomyId: string, id: string) {
  return (await listed(page, taxonomyId, id)).isDeleted;
}

interface Slip {
  id: string;
  patientId: string;
  branchId: string;
  status: number;
}

const TOOTH = { toothCode: 16, selected: true, top: false, right: false, bottom: false, left: false, center: false };

/** An open treatment slip of the branch — where "used in a plan" puts the service. */
async function openSlip(page: Page) {
  const slips = await call<{ items: Slip[] }>(page, "GET", "/api/v1/app/patient-treatments?maxResultCount=300");
  const slip = slips.body.items.find((s) => s.branchId === BRANCH && s.status !== 5 && s.status !== 6);
  expect(slip, "the demo clinic should have an open treatment slip").toBeTruthy();
  return slip!;
}

function addLine(page: Page, slipId: string, serviceId: string, price: number) {
  return call(page, "POST", `/api/v1/app/patient-treatments/${slipId}/services`, {
    serviceId, price, quantity: 1, discountType: 0, discountValue: 0, status: 1, teeth: [TOOTH],
  });
}

/** Puts `serviceId` on an open treatment slip of the branch — the "used in a plan" of the bug. */
async function useInPlan(page: Page, serviceId: string, price = 200000) {
  const slip = await openSlip(page);
  const added = await addLine(page, slip.id, serviceId, price);
  expect(added.status, JSON.stringify(added.body)).toBe(200);
  return slip;
}

/** The names the slip's lines of `serviceId` carry, read back from the server. */
async function lineNames(page: Page, slipId: string, serviceId: string) {
  const slip = await call<{ services: { serviceId: string; serviceName: string | null }[] }>(
    page, "GET", `/api/v1/app/patient-treatments/${slipId}`,
  );
  expect(slip.status, JSON.stringify(slip.body)).toBe(200);
  return slip.body.services.filter((l) => l.serviceId === serviceId).map((l) => l.serviceName);
}

/** What a picker is offered: the group's live services ("Chọn Dịch Vụ" asks for isDeleted=false). */
async function offered(page: Page, taxonomyId: string) {
  const res = await call<{ items: Entry[] }>(
    page, "GET", `${ENTRIES}?group=care_service&clinicBranchId=${BRANCH}&taxonomyId=${taxonomyId}&isDeleted=false&maxResultCount=100`,
  );
  return res.body.items.map((e) => e.id);
}

test.describe("Danh mục > Dịch vụ — xoá dịch vụ đang được sử dụng", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/taxonomy/service");
  });

  test("BA 2026-12-11: a service used on a slip deletes; the slip keeps its name and no picker offers it again", async ({ page }) => {
    const id = runId();
    // At the top, so the tab opens on it whatever else the clinic holds; it is
    // never empty, so the specs that add to the first group still find rows.
    const group = await call<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST Đang dùng ${id}`, sortOrder: 0,
    });
    expect(group.status).toBe(200);
    const taxonomyId = group.body.id;

    const usedName = `DUNG-TEST Dịch vụ dùng ${id}`;
    const parkedName = `DUNG-TEST Dịch vụ dùng 2 ${id}`;
    const used = await call<Entry>(page, "POST", ENTRIES, { taxonomyId, name: usedName, price: 200000, sortOrder: 0 });
    const parked = await call<Entry>(page, "POST", ENTRIES, { taxonomyId, name: parkedName, price: 100000, sortOrder: 0 });
    expect(used.status).toBe(200);
    expect(parked.status).toBe(200);
    const slip = await useInPlan(page, used.body.id);
    await useInPlan(page, parked.body.id, 100000);

    await page.goto(`/taxonomy/service?group=${taxonomyId}`);
    const usedRow = page.getByRole("row", { name: new RegExp(usedName) });
    await expect(usedRow).toBeVisible();

    // ── The bin icon: confirm → deleted, no "đang được sử dụng" refusal ──────
    await usedRow.getByRole("button", { name: /^Xoá / }).click();
    const confirm = page.getByRole("dialog").filter({ hasText: "Xác nhận xoá" });
    const deleted = page.waitForResponse(
      (res) => res.request().method() === "DELETE" && res.url().includes(`${ENTRIES}/${used.body.id}`),
    );
    await confirm.getByRole("button", { name: /Xoá$/ }).click();
    expect((await deleted).status()).toBeLessThan(300);
    await expect(confirm).toBeHidden();
    await expect(page.getByText(IN_USE_MESSAGE)).toHaveCount(0);

    // Off the table (BA 2026-12-21), marked deleted on the server.
    await expect(usedRow).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(parkedName) })).toBeVisible();
    await expect(usedRow).toHaveCount(0);
    expect(await isDeleted(page, taxonomyId, used.body.id)).toBe(true);

    // ── The other door: the dialog's "Đã xoá" status is the same delete ──────
    const parkedRes = await call(page, "PUT", `${ENTRIES}/${parked.body.id}`, {
      taxonomyId, name: parkedName, price: 100000, sortOrder: 0, isActive: true, isDeleted: true,
    });
    expect(parkedRes.status, JSON.stringify(parkedRes.body)).toBe(200);
    expect(await isDeleted(page, taxonomyId, parked.body.id)).toBe(true);

    // ── The slip that already holds them still names them ────────────────────
    expect(await lineNames(page, slip.id, used.body.id)).toContain(usedName);
    expect(await lineNames(page, slip.id, parked.body.id)).toContain(parkedName);

    // ── …but nothing can pick them again ─────────────────────────────────────
    const live = await offered(page, taxonomyId);
    expect(live).not.toContain(used.body.id);
    expect(live).not.toContain(parked.body.id);

    const newLine = await addLine(page, slip.id, used.body.id, 200000);
    expect(newLine.status).toBeGreaterThanOrEqual(400);
    expect(newLine.body.error?.code).toBe(NOT_IN_CATALOG_CODE);

    const me = await call<{ currentUser: { id: string } }>(page, "GET", "/api/abp/application-configuration");
    const advise = await call(page, "POST", "/api/v1/app/patient-advises", {
      patientId: slip.patientId, clinicBranchId: BRANCH, serviceId: used.body.id, staffId: me.body.currentUser.id,
      originalPrice: 200000, price: 200000, quantity: 1, discountType: 0, discountValue: 0, teeth: [TOOTH],
    });
    expect(advise.status).toBeGreaterThanOrEqual(400);
    expect(advise.body.error?.code).toBe(NOT_IN_CATALOG_CODE);

    // ── Restoring it from the dialog makes it pickable again ─────────────────
    const restored = await call(page, "PUT", `${ENTRIES}/${used.body.id}`, {
      taxonomyId, name: usedName, price: 200000, sortOrder: 0, isActive: true, isDeleted: false,
    });
    expect(restored.status, JSON.stringify(restored.body)).toBe(200);
    expect(await offered(page, taxonomyId)).toContain(used.body.id);
  });

  test("bug 21: the delete confirm shows the service code and says the row is hidden", async ({ page }) => {
    const id = runId();
    const group = await call<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST Xoá mềm ${id}`, sortOrder: 0,
    });
    expect(group.status).toBe(200);
    const name = `DUNG-TEST Dịch vụ xoá mềm ${id}`;
    const entry = await call<Entry>(page, "POST", ENTRIES, { taxonomyId: group.body.id, name, price: 100000, sortOrder: 0 });
    expect(entry.status).toBe(200);
    expect(entry.body.code, "the server draws a service code").toBeTruthy();

    await page.goto(`/taxonomy/service?group=${group.body.id}`);
    const row = page.getByRole("row", { name: new RegExp(name) });
    await row.getByRole("button", { name: /^Xoá / }).click();

    const confirm = page.getByRole("dialog").filter({ hasText: "Xác nhận xoá dịch vụ" });
    await expect(confirm).toContainText(`Bạn có chắc muốn xoá dịch vụ ${name} (mã ${entry.body.code}) không?`);
    await expect(confirm).toContainText("Mục này sẽ được ẩn khỏi danh mục; dữ liệu đã dùng mục này vẫn giữ nguyên.");
    await expect(confirm).not.toContainText("không thể hoàn tác");
    await expect(confirm).not.toContainText("gạch ngang");

    // …and that is what happens: the row leaves the table (BA 2026-12-21),
    // while the server keeps it as a soft-deleted record.
    await confirm.getByRole("button", { name: /Xoá$/ }).click();
    await expect(confirm).toBeHidden();
    await expect(row).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".bd-cat-count")).toHaveText("0 bản ghi");
    await expect(row).toHaveCount(0);
    expect(await isDeleted(page, group.body.id, entry.body.id)).toBe(true);
  });

  test("a combo picked into a plan deletes and keeps its name on the slip; deleting a combo leaves its services alone", async ({ page }) => {
    const id = runId();
    const group = await call<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST Combo đang dùng ${id}`, sortOrder: 0,
    });
    expect(group.status).toBe(200);
    const taxonomyId = group.body.id;

    const single = (name: string) =>
      call<Entry>(page, "POST", ENTRIES, { taxonomyId, name, price: 100000, sortOrder: 0 });
    const combo = (name: string, parts: Entry[]) =>
      call<Entry>(page, "POST", ENTRIES, {
        taxonomyId, name, sortOrder: 0, isCombo: true,
        comboItems: parts.map((p) => ({ componentEntryId: p.id, quantity: 1, unitPrice: 90000 })),
      });

    const partA = await single(`DUNG-TEST Thành phần A ${id}`);
    const partB = await single(`DUNG-TEST Thành phần B ${id}`);
    expect(partA.status, JSON.stringify(partA.body)).toBe(200);
    expect(partB.status, JSON.stringify(partB.body)).toBe(200);

    // ── A combo is picked as one line under its own id ──────────────────────
    const usedComboName = `DUNG-TEST Combo dùng ${id}`;
    const usedCombo = await combo(usedComboName, [partA.body, partB.body]);
    expect(usedCombo.status, JSON.stringify(usedCombo.body)).toBe(200);
    const slip = await useInPlan(page, usedCombo.body.id, 180000);

    // ── A combo nobody picked deletes, though one of its services is in a plan ──
    await useInPlan(page, partA.body.id, 100000);
    const freeCombo = await combo(`DUNG-TEST Combo trống ${id}`, [partA.body, partB.body]);
    expect(freeCombo.status, JSON.stringify(freeCombo.body)).toBe(200);
    const gone = await call(page, "DELETE", `${ENTRIES}/${freeCombo.body.id}`);
    expect(gone.status, JSON.stringify(gone.body)).toBeLessThan(300);
    expect(await isDeleted(page, taxonomyId, freeCombo.body.id)).toBe(true);
    // …and that leaves the service itself alone.
    expect(await isDeleted(page, taxonomyId, partA.body.id)).toBe(false);

    // ── A service that is only a combo component is not "in use": it deletes,
    // and leaves the live combo that held it (BA rule) ──────────────────────
    const partOnly = await call(page, "DELETE", `${ENTRIES}/${partB.body.id}`);
    expect(partOnly.status, JSON.stringify(partOnly.body)).toBeLessThan(300);
    expect(await isDeleted(page, taxonomyId, partB.body.id)).toBe(true);

    // The combo keeps working with what is left: named, priced by its rows, saved and sold.
    const held = await listed(page, taxonomyId, usedCombo.body.id);
    expect(held.comboItems.map((i) => i.componentName)).toEqual([`DUNG-TEST Thành phần A ${id}`]);
    expect(held.price).toBe(90000);
    // A deleted combo is left as it was.
    expect((await listed(page, taxonomyId, freeCombo.body.id)).comboItems).toHaveLength(2);

    const resaved = await call(page, "PUT", `${ENTRIES}/${usedCombo.body.id}`, {
      taxonomyId, name: held.name, sortOrder: 0, isActive: true, isDeleted: false, isCombo: true,
      comboItems: held.comboItems.map(({ componentEntryId, quantity, unitPrice }) => ({ componentEntryId, quantity, unitPrice })),
    });
    expect(resaved.status, JSON.stringify(resaved.body)).toBe(200);
    await useInPlan(page, usedCombo.body.id, 90000);

    // ── …and, picked twice, it still deletes; the slip keeps naming it ───────
    const gonePicked = await call(page, "DELETE", `${ENTRIES}/${usedCombo.body.id}`);
    expect(gonePicked.status, JSON.stringify(gonePicked.body)).toBeLessThan(300);
    expect(await isDeleted(page, taxonomyId, usedCombo.body.id)).toBe(true);
    const names = await lineNames(page, slip.id, usedCombo.body.id);
    expect(names.length).toBeGreaterThanOrEqual(2);
    expect(new Set(names)).toEqual(new Set([usedComboName]));
  });

  test("BA: deleting a combo component names the combo, takes it out, and keeps who and when", async ({ page }) => {
    const id = runId();
    const group = await call<{ id: string }>(page, "POST", TAXONOMIES, {
      clinicBranchId: BRANCH, group: "care_service", name: `DUNG-TEST Gỡ combo ${id}`, sortOrder: 0,
    });
    expect(group.status).toBe(200);
    const taxonomyId = group.body.id;
    const me = await call<{ currentUser: { id: string } }>(page, "GET", "/api/abp/application-configuration");

    const single = async (name: string) =>
      (await call<Entry>(page, "POST", ENTRIES, { taxonomyId, name, price: 100000, sortOrder: 0 })).body;
    const combo = (name: string, parts: Entry[]) =>
      call<Entry>(page, "POST", ENTRIES, {
        taxonomyId, name, sortOrder: 0, isCombo: true,
        comboItems: parts.map((p) => ({ componentEntryId: p.id, quantity: 1, unitPrice: 90000 })),
      });

    const partC = await single(`DUNG-TEST Thành phần C ${id}`);
    const partD = await single(`DUNG-TEST Thành phần D ${id}`);
    const partE = await single(`DUNG-TEST Thành phần E ${id}`);
    const trioName = `DUNG-TEST Combo ba ${id}`;
    const soloName = `DUNG-TEST Combo một ${id}`;
    const trio = await combo(trioName, [partC, partD, partE]);
    const solo = await combo(soloName, [partE]);
    expect(trio.status, JSON.stringify(trio.body)).toBe(200);
    expect(solo.status, JSON.stringify(solo.body)).toBe(200);

    await page.goto(`/taxonomy/service?group=${taxonomyId}`);
    const confirm = page.getByRole("dialog").filter({ hasText: "Xác nhận xoá" });

    // ── The bin icon: the confirmation names the combo, "Xoá" takes C out of it ──
    const rowC = page.getByRole("row", { name: new RegExp(partC.name) });
    await rowC.getByRole("button", { name: /^Xoá / }).click();
    await expect(confirm.getByRole("alert")).toHaveText(IN_COMBOS(trioName));
    const before = Date.now();
    await confirm.getByRole("button", { name: /Xoá$/ }).click();
    await expect(confirm).toBeHidden();

    await page.reload();
    const deletedC = await listed(page, taxonomyId, partC.id);
    expect(deletedC.isDeleted).toBe(true);
    expect(deletedC.deleterId).toBe(me.body.currentUser.id);
    expect(new Date(deletedC.deletionTime!).getTime()).toBeGreaterThan(before - 60_000);
    let held = await listed(page, taxonomyId, trio.body.id);
    expect(held.comboItems.map((i) => i.componentEntryId)).toEqual([partD.id, partE.id]);
    expect(held.price).toBe(180000);

    // ── The dialog's "Đã xoá" is the same delete: the notice, then Lưu ───────
    const rowD = page.getByRole("row", { name: new RegExp(partD.name) });
    await rowD.getByRole("button", { name: /^Chỉnh sửa / }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Đã xoá").click();
    await expect(dialog.getByRole("alert").filter({ hasText: "combo" })).toHaveText(IN_COMBOS(trioName));
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden();

    const deletedD = await listed(page, taxonomyId, partD.id);
    expect(deletedD.isDeleted).toBe(true);
    expect(deletedD.deleterId).toBe(me.body.currentUser.id);
    expect(deletedD.deletionTime).toBeTruthy();
    held = await listed(page, taxonomyId, trio.body.id);
    expect(held.comboItems.map((i) => i.componentEntryId)).toEqual([partE.id]);
    expect(held.price).toBe(90000);

    // ── E is now the only part of both combos: named, and refused ────────────
    const holders = await call<{ items: { name: string; isLastComponent: boolean }[] }>(
      page, "GET", `${ENTRIES}/${partE.id}/combo-holders`,
    );
    expect(holders.body.items.map((h) => `${h.name}|${h.isLastComponent}`).sort()).toEqual(
      [`${trioName}|true`, `${soloName}|true`].sort(),
    );

    await page.reload();
    const rowE = page.getByRole("row", { name: new RegExp(partE.name) });
    await rowE.getByRole("button", { name: /^Xoá / }).click();
    await expect(confirm.getByRole("alert")).toContainText("Dịch vụ là thành phần duy nhất của combo:");
    await expect(confirm.getByRole("alert")).toContainText(soloName);
    const refused = page.waitForResponse(
      (res) => res.request().method() === "DELETE" && res.url().includes(`${ENTRIES}/${partE.id}`),
    );
    await confirm.getByRole("button", { name: /Xoá$/ }).click();
    expect((await refused).status()).toBeGreaterThanOrEqual(400);
    await expect(page.getByText(/Dịch vụ là thành phần duy nhất của combo "DUNG-TEST Combo/)).toBeVisible();

    const parked = await call(page, "PUT", `${ENTRIES}/${partE.id}`, {
      taxonomyId, name: partE.name, price: 100000, sortOrder: 0, isActive: true, isDeleted: true,
    });
    expect(parked.body.error?.code).toBe(LAST_PART_CODE);

    // Nothing moved: E is live and both combos still hold it.
    expect(await isDeleted(page, taxonomyId, partE.id)).toBe(false);
    expect((await listed(page, taxonomyId, trio.body.id)).comboItems).toHaveLength(1);
    expect((await listed(page, taxonomyId, solo.body.id)).comboItems).toHaveLength(1);
  });
});
