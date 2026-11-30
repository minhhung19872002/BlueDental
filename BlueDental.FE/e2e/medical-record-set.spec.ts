import { expect, test, type Locator, type Page } from "@playwright/test";
import { BRANCH2_USER, login } from "./fixtures/auth";
import { call } from "./fixtures/timekeepingStaff";
import { expandForm } from "./fixtures/medicalRecordIndex";
import {
  SETS_API,
  SHEETS_API,
  openBenhAn,
  seedPatientWithSlips,
  setsOf,
  slipsOf,
  type SeededPatient,
} from "./fixtures/medicalRecordSet";

/**
 * Feature: Bộ hồ sơ bệnh án — the clinic's own design (save/P1710.drawio,
 * 2026-10-17). A patient's Bệnh án sheets are kept in sets, each opened for
 * one or more treatment slips; a sheet or a set is cancelled, never deleted.
 *
 * Real stack throughout: each test seeds a patient of its own (diagnosis slip →
 * consulting lines → three treatment slips) through the real API, drives the UI,
 * and reads the result back from PostgreSQL through the API. Nothing is
 * intercepted.
 */

const picker = (page: Page) => page.locator(".rs-picker-trigger");

/**
 * Each slip is one table row, its cells side by side left to right. R-1213:
 * the Labo Phiếu yêu cầu's `.rs-slip` (a flex column) once matched the row
 * class here too and stacked every cell under the tick box.
 */
async function expectSlipRowsLaidOut(scope: Locator) {
  const rows = scope.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all()) {
    await expect(row).toHaveCSS("display", "table-row");
    const boxes = await row.locator("> td").evaluateAll((cells) =>
      cells.map((cell) => {
        const box = cell.getBoundingClientRect();
        return { top: box.top, left: box.left };
      }),
    );
    expect(boxes.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < boxes.length; i++) {
      expect(Math.abs(boxes[i].top - boxes[0].top)).toBeLessThan(2);
      expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left);
    }
  }
}

/** Opens the set dialog from the picker's "+ Tạo bộ hồ sơ mới", or the pencil of a set. */
async function openFromPicker(page: Page, action: string) {
  await picker(page).click();
  await page.getByRole("button", { name: action }).click();
  return page.getByRole("dialog");
}

test.describe("Bộ hồ sơ bệnh án", () => {
  test.describe.configure({ timeout: 120_000 });

  let patient: SeededPatient;

  test.beforeEach(async ({ page }) => {
    await login(page);
    patient = await seedPatientWithSlips(page);
  });

  test("a set is made from ticked slips, numbered for the patient and day, and shows only the forms kept", async ({
    page,
  }) => {
    await openBenhAn(page, patient.id);

    // No set yet: only the slips not in any set, each with its diagnosis — the
    // intro and the nine forms above them are gone (the clinic's ask).
    const free = page.locator(".rs-free");
    await expect(
      free.getByRole("heading", { name: "Phiếu điều trị chưa thuộc bộ nào" }),
    ).toBeVisible();
    await expect(page.getByText("Bệnh nhân chưa có bộ hồ sơ bệnh án")).toHaveCount(0);
    for (const slip of patient.slips) {
      await expect(free.getByRole("checkbox", { name: slip.code })).toBeVisible();
    }
    await expect(free.getByText(patient.diagnosisName).first()).toBeVisible();
    await expectSlipRowsLaidOut(free);
    const create = free.getByRole("button", { name: "Tạo hồ sơ" });
    await expect(create).toBeDisabled();

    for (const slip of patient.slips) await free.getByRole("checkbox", { name: slip.code }).check();
    await create.click();

    const dialog = page.getByRole("dialog", { name: /Tạo bộ hồ sơ bệnh án mới/ });
    await expect(dialog).toBeVisible();
    for (const slip of patient.slips) {
      await expect(dialog.getByRole("checkbox", { name: slip.code })).toBeChecked();
    }
    await expectSlipRowsLaidOut(dialog.locator(".rs-slips"));
    await dialog.getByRole("checkbox", { name: "9. Phiếu chăm sóc" }).uncheck();
    // The reference's nine forms and the clinic's mẫu 10, 11 and 12.
    await expect(dialog).toContainText(
      `${patient.slips.length} phiếu điều trị · 12 mục · hiển thị 11`,
    );
    await dialog.getByRole("button", { name: "Tạo bộ hồ sơ" }).click();
    await expect(page.getByText("Đã tạo bộ hồ sơ").first()).toBeVisible();

    // HS{Mã KH}-{DDMMYYYY}-01, under it "{Mã phiếu chẩn đoán} - {Mã phiếu điều trị}" of the newest slip.
    const code = new RegExp(`^HS${patient.code}-\\d{8}-01$`);
    const [set] = await setsOf(page, patient.id);
    expect(set.code).toMatch(code);
    expect(set.plans.map((plan) => plan.treatmentPlanId).sort()).toEqual(
      patient.slips.map((slip) => slip.id).sort(),
    );
    expect(set.visibleForms).not.toContain(9);
    await expect(picker(page)).toContainText(set.code);
    await expect(picker(page)).toContainText(
      `${patient.diagnosisSlipCode} - ${patient.slips.at(-1)!.code}`,
    );
    await expect(page.locator(".pd-medical-form")).toHaveCount(11);
    await expect(page.locator(".pd-medical-form", { hasText: "Phiếu chăm sóc" })).toHaveCount(0);

    // Both slips are now held: none is left free.
    expect(
      (await slipsOf(page, patient.id)).every(
        (slip) => slip.recordSets.length === 1 && slip.recordSets[0].id === set.id,
      ),
    ).toBe(true);

    // The doctor picker above the sheet is gone (the clinic's ask).
    await page
      .locator(".pd-medical-form", { hasText: "Bìa hồ sơ bệnh án" })
      .getByRole("button", { name: "Thêm" })
      .click();
    await expect(page.getByText("Đã thêm phiếu bệnh án").first()).toBeVisible();
    await expect(page.locator(".pd-medical-canvas-head")).toBeVisible();
    await expect(page.locator(".pd-medical-canvas-head .ant-select")).toHaveCount(0);

    // A reload reads it all back.
    await page.reload();
    await expect(picker(page)).toContainText(set.code);
    await expect(page.locator(".pd-medical-form")).toHaveCount(11);

    // Mục hiển thị is edited the same way, the clinic's mẫu 10 included:
    // unticked it leaves the set and the index, ticked again both have it back.
    for (const [shown, rows] of [
      [false, 10],
      [true, 11],
    ] as const) {
      const edit = await openFromPicker(page, `Sửa bộ hồ sơ ${set.code}`);
      await expect(edit).toContainText("Bộ hồ sơ luôn gồm đủ 12 mục");
      const contract = edit.getByRole("checkbox", { name: "10. Hợp đồng thỏa thuận niềng răng" });
      await (shown ? contract.check() : contract.uncheck());
      await edit.getByRole("button", { name: "Lưu" }).click();
      await expect
        .poll(async () => (await setsOf(page, patient.id))[0].visibleForms.includes(10))
        .toBe(shown);
      await page.reload();
      await expect(page.locator(".pd-medical-form")).toHaveCount(rows);
    }
  });

  test("a sheet is cancelled with a reason, kept as Đã hủy, and can no longer change", async ({
    page,
  }) => {
    const made = await call<{ id: string }>(page, SETS_API, {
      method: "POST",
      json: { patientId: patient.id, treatmentPlanIds: [patient.slips[0].id], visibleForms: [] },
    });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    await openBenhAn(page, patient.id);

    const row = page.locator(".pd-medical-form", { hasText: "Bìa hồ sơ bệnh án" });
    await row.getByRole("button", { name: "Thêm" }).click();
    await expect(row.locator(".pd-sheet-card")).toHaveCount(1);
    await row.getByRole("button", { name: "Thêm" }).click();
    await expect(row.locator(".pd-sheet-card")).toHaveCount(2);
    // No stamp tick any more.
    await expect(page.locator(".pd-sheet-check")).toHaveCount(0);

    const first = row.locator(".pd-sheet-card").first();
    await first.getByRole("button", { name: "Hủy Bìa hồ sơ bệnh án" }).click();
    const dialog = page.getByRole("dialog", { name: /Hủy phiếu/ });
    await expect(dialog).toContainText("Bìa hồ sơ bệnh án · Bản 01");
    // The reason is required.
    await dialog.getByRole("button", { name: "Hủy phiếu" }).click();
    await expect(dialog.getByText("Vui lòng nhập lý do hủy")).toBeVisible();
    await dialog.getByLabel("Lý do hủy").fill("Ghi sai ngày tái khám");
    const cancelled = page.waitForResponse(
      (res) =>
        /\/patient-medical-records\/[0-9a-f-]{36}\/cancel$/.test(res.url()) &&
        res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Hủy phiếu" }).click();
    expect((await cancelled).ok()).toBeTruthy();
    await expect(page.getByText("Đã hủy phiếu").first()).toBeVisible();

    // Kept, after a reload, as Đã hủy with its number — and only printable.
    await page.reload();
    const kept = (await expandForm(page, "Bìa hồ sơ bệnh án")).locator(".pd-sheet-card").first();
    await expect(kept).toHaveClass(/pd-sheet-card--cancelled/);
    await expect(kept).toContainText("Bản 01");
    await expect(kept).toContainText("Đã hủy");
    await expect(kept.getByRole("button", { name: /^Hủy / })).toHaveCount(0);
    await expect(kept.getByRole("button", { name: /^In nhanh/ })).toHaveCount(1);
    // The row counts every copy it lists, the cancelled one too (R-1345).
    await expect(
      page.locator(".pd-medical-form", { hasText: "Bìa hồ sơ bệnh án" }).locator(".pd-medical-form-count"),
    ).toHaveText("2");

    await kept.locator(".pd-sheet-open").click();
    await expect(page.locator(".pd-medical-canvas-head")).toContainText("Phiếu đã hủy");
    await expect(
      page.locator(".pd-medical-bar").getByRole("button", { name: "Lưu" }),
    ).toBeDisabled();

    // Logged: who, when, why. And the server refuses to change it.
    const sheets = await call<{
      items: {
        id: string;
        cancelledAt: string | null;
        cancelReason: string | null;
        cancellerName: string | null;
      }[];
    }>(page, `${SHEETS_API}?patientId=${patient.id}&maxResultCount=10`);
    const sheet = sheets.body.items.find((item) => item.cancelledAt);
    expect(sheet?.cancelReason).toBe("Ghi sai ngày tái khám");
    expect(sheet?.cancellerName).toBeTruthy();
    const edit = await call<{ error?: { code?: string } }>(page, `${SHEETS_API}/${sheet!.id}`, {
      method: "PUT",
      json: { content: JSON.stringify({ fieldValues: {} }) },
    });
    expect(edit.status).toBe(403);
    expect(edit.body.error?.code).toBe("BlueDental:Patient:0028");
    // A sheet is never deleted.
    expect(
      (await call(page, `${SHEETS_API}/${sheet!.id}`, { method: "DELETE" })).status,
    ).toBeGreaterThanOrEqual(400);
  });

  test("Ẩn hồ sơ đã hủy is ticked on a new set, hides cancelled copies without renumbering, and unticked shows them again (R-1331)", async ({
    page,
  }) => {
    await openBenhAn(page, patient.id);
    const free = page.locator(".rs-free");
    await free.getByRole("checkbox", { name: patient.slips[0].code }).check();
    await free.getByRole("button", { name: "Tạo hồ sơ" }).click();

    const dialog = page.getByRole("dialog", { name: /Tạo bộ hồ sơ bệnh án mới/ });
    await expect(dialog.getByRole("checkbox", { name: "Ẩn hồ sơ đã hủy" })).toBeChecked();
    await dialog.getByRole("button", { name: "Tạo bộ hồ sơ" }).click();
    await expect(page.getByText("Đã tạo bộ hồ sơ").first()).toBeVisible();
    const [set] = await setsOf(page, patient.id);
    expect(set.hideCancelledSheets).toBe(true);

    // Two copies of the cover; Bản 01 is cancelled.
    const cover = () => page.locator(".pd-medical-form", { hasText: "Bìa hồ sơ bệnh án" });
    await cover().getByRole("button", { name: "Thêm" }).click();
    await expect(cover().locator(".pd-sheet-card")).toHaveCount(1);
    await cover().getByRole("button", { name: "Thêm" }).click();
    await expect(cover().locator(".pd-sheet-card")).toHaveCount(2);
    await cover()
      .locator(".pd-sheet-card")
      .first()
      .getByRole("button", { name: "Hủy Bìa hồ sơ bệnh án" })
      .click();
    const cancel = page.getByRole("dialog", { name: /Hủy phiếu/ });
    await cancel.getByLabel("Lý do hủy").fill("Tạo trùng");
    await cancel.getByRole("button", { name: "Hủy phiếu" }).click();
    await expect(page.getByText("Đã hủy phiếu").first()).toBeVisible();

    // Gone from the index at once and after a reload; Bản 02 keeps its number,
    // and the count reads only what is shown.
    for (const reload of [false, true]) {
      if (reload) {
        await page.reload();
        await expandForm(page, "Bìa hồ sơ bệnh án");
      }
      await expect(cover().locator(".pd-sheet-card")).toHaveCount(1);
      await expect(cover().locator(".pd-sheet-card")).toContainText("Bản 02");
      await expect(cover().locator(".pd-sheet-card--cancelled")).toHaveCount(0);
      await expect(cover().locator(".pd-medical-form-count")).toHaveText("1");
      await expect(cover().locator(".pd-medical-form-count")).toHaveAttribute("title", "1 bản");
    }
    // Toàn bộ shows only the live copy too.
    await page.locator(".pd-medical-bar").getByRole("button", { name: "Toàn bộ" }).click();
    await expect(page.getByText("Phiếu đã hủy")).toHaveCount(0);

    // Unticked: back, marked Đã hủy, with its own number.
    let edit = await openFromPicker(page, `Sửa bộ hồ sơ ${set.code}`);
    const hide = edit.getByRole("checkbox", { name: "Ẩn hồ sơ đã hủy" });
    await expect(hide).toBeChecked();
    await hide.uncheck();
    await edit.getByRole("button", { name: "Lưu" }).click();
    await expect.poll(async () => (await setsOf(page, patient.id))[0].hideCancelledSheets).toBe(false);
    await page.reload();
    await expandForm(page, "Bìa hồ sơ bệnh án");
    await expect(cover().locator(".pd-sheet-card")).toHaveCount(2);
    await expect(cover().locator(".pd-sheet-card--cancelled")).toContainText("Bản 01");
    await expect(cover().locator(".pd-medical-form-count")).toHaveText("2");

    // The edit dialog reads what was saved; a set made without the flag keeps false.
    edit = await openFromPicker(page, `Sửa bộ hồ sơ ${set.code}`);
    await expect(edit.getByRole("checkbox", { name: "Ẩn hồ sơ đã hủy" })).not.toBeChecked();
    await edit.getByRole("button", { name: "Huỷ" }).click();
    const plain = await call<{ hideCancelledSheets: boolean }>(page, SETS_API, {
      method: "POST",
      json: { patientId: patient.id, treatmentPlanIds: [patient.slips[1].id], visibleForms: [] },
    });
    expect(plain.status, JSON.stringify(plain.body)).toBe(200);
    expect(plain.body.hideCancelledSheets).toBe(false);
  });

  test("a slip another set holds joins a second set too (R-1344); each set keeps its own sheets; a started one stays; cancelling one set leaves the other", async ({
    page,
    browser,
  }) => {
    const [a, b, c] = patient.slips;
    const first = await call<{ id: string; code: string }>(page, SETS_API, {
      method: "POST",
      json: { patientId: patient.id, treatmentPlanIds: [a.id, b.id], visibleForms: [] },
    });
    expect(first.status).toBe(200);
    await openBenhAn(page, patient.id);

    // A new set may take a slip the first set holds: nothing is locked, and
    // each row names the set already holding it.
    let dialog = await openFromPicker(page, "Tạo bộ hồ sơ mới");
    await expect(dialog.getByRole("checkbox", { name: a.code })).toBeEnabled();
    await expect(dialog.getByRole("checkbox", { name: b.code })).toBeEnabled();
    const rowOf = (code: string) =>
      dialog.locator(".rs-slip-row", { has: page.getByRole("checkbox", { name: code }) });
    await expect(rowOf(a.code)).toContainText("Đã thêm vào hồ sơ");
    await expect(rowOf(a.code)).toContainText(first.body.code);
    await expect(rowOf(c.code)).toContainText("Chưa thêm vào bệnh án");
    await dialog.getByRole("checkbox", { name: a.code }).check();
    await dialog.getByRole("checkbox", { name: c.code }).check();
    await dialog.getByRole("button", { name: "Tạo bộ hồ sơ" }).click();
    await expect(page.getByText("Đã tạo bộ hồ sơ").first()).toBeVisible();

    let sets = await setsOf(page, patient.id);
    const second = sets.find((set) => set.id !== first.body.id)!;
    expect(second.code).toMatch(/-02$/);
    expect(second.plans.map((plan) => plan.treatmentPlanId).sort()).toEqual([a.id, c.id].sort());
    // The first set still holds both of its slips.
    expect(
      sets
        .find((set) => set.id === first.body.id)!
        .plans.map((plan) => plan.treatmentPlanId)
        .sort(),
    ).toEqual([a.id, b.id].sort());
    // a now reads both sets, oldest first.
    const held = (await slipsOf(page, patient.id)).find((slip) => slip.treatmentPlanId === a.id)!;
    expect(held.recordSets.map((set) => set.id)).toEqual([first.body.id, second.id]);

    // The edit view of the second set takes b as well — straight from the first, no step out.
    dialog = await openFromPicker(page, `Sửa bộ hồ sơ ${second.code}`);
    await expect(dialog.getByRole("checkbox", { name: b.code })).toBeEnabled();
    await dialog.getByRole("checkbox", { name: b.code }).check();
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect
      .poll(
        async () =>
          (await setsOf(page, patient.id)).find((set) => set.id === second.id)!.plans.length,
      )
      .toBe(3);

    // Each set keeps its own sheets: a Bìa written in the second set leaves the
    // first set's Bìa as it was.
    const bia = async (setId: string) => {
      const made = await call<{ id: string }>(page, SHEETS_API, {
        method: "POST",
        json: { patientId: patient.id, recordSetId: setId, form: 1, title: "Bìa hồ sơ bệnh án" },
      });
      expect(made.status, JSON.stringify(made.body)).toBe(200);
      return made.body.id;
    };
    const firstBia = await bia(first.body.id);
    const secondBia = await bia(second.id);
    const written = JSON.stringify({ fieldValues: { "R-1344": "chỉ bộ 02" } });
    const save = await call(page, `${SHEETS_API}/${secondBia}`, {
      method: "PUT",
      json: { content: written },
    });
    expect(save.status, JSON.stringify(save.body)).toBe(200);
    const sheetsNow = await call<{
      items: { id: string; recordSetId: string; content: string | null }[];
    }>(page, `${SHEETS_API}?patientId=${patient.id}&maxResultCount=50`);
    const byId = new Map(sheetsNow.body.items.map((sheet) => [sheet.id, sheet]));
    expect(byId.get(secondBia)!.content).toBe(written);
    expect(byId.get(secondBia)!.recordSetId).toBe(second.id);
    expect(byId.get(firstBia)!.content ?? "").not.toContain("chỉ bộ 02");
    expect(byId.get(firstBia)!.recordSetId).toBe(first.body.id);

    // Treatment starts on c: from now on it stays in its set.
    const done = await call(
      page,
      `/api/v1/app/patient-treatments/${c.id}/services/${c.lineId}/complete`,
      {
        method: "POST",
        branchId: patient.branchId,
      },
    );
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const dropped = await call<{ error?: { code?: string } }>(page, `${SETS_API}/${second.id}`, {
      method: "PUT",
      json: { treatmentPlanIds: [b.id], visibleForms: [] },
    });
    expect(dropped.status).toBe(403);
    expect(dropped.body.error?.code).toBe("BlueDental:Patient:0026");

    // No reload: the dialog was opened on this page before the slip started,
    // and opening it again reads the slips afresh — the status is today's.
    dialog = await openFromPicker(page, `Sửa bộ hồ sơ ${second.code}`);
    const startedRow = dialog.locator(".rs-slip-row", {
      has: page.getByRole("checkbox", { name: c.code }),
    });
    await expect(startedRow).toContainText("Hoàn thành");
    await expect(dialog.getByRole("checkbox", { name: c.code })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: c.code })).toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: b.code })).toBeEnabled();
    await expect(dialog.getByRole("checkbox", { name: a.code })).toBeEnabled();
    await dialog.getByRole("button", { name: "Huỷ" }).click();

    // Started, c may still join the first set; there it is locked in at once.
    dialog = await openFromPicker(page, `Sửa bộ hồ sơ ${first.body.code}`);
    await expect(dialog.getByRole("checkbox", { name: c.code })).toBeEnabled();
    await dialog.getByRole("checkbox", { name: c.code }).check();
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect
      .poll(
        async () =>
          (await setsOf(page, patient.id)).find((set) => set.id === first.body.id)!.plans.length,
      )
      .toBe(3);
    dialog = await openFromPicker(page, `Sửa bộ hồ sơ ${first.body.code}`);
    await expect(dialog.getByRole("checkbox", { name: c.code })).toBeDisabled();
    await dialog.getByRole("button", { name: "Huỷ" }).click();

    // Another branch cannot see the patient's sets at all.
    const other = await browser.newContext();
    try {
      const otherPage = await other.newPage();
      await login(otherPage, BRANCH2_USER);
      const peek = await call(otherPage, `${SETS_API}?patientId=${patient.id}`);
      expect(peek.status).toBe(404);
    } finally {
      await other.close();
    }

    // Cancelling the second set: kept, marked Đã hủy, last in the list; its
    // slips are let go, and stay in the first set.
    await picker(page).click();
    await page.getByRole("button", { name: `Hủy bộ hồ sơ ${second.code}` }).click();
    const confirm = page.getByRole("dialog", { name: /Hủy bộ hồ sơ/ });
    await expect(confirm).toContainText(`${second.code} · 3 phiếu điều trị`);
    await confirm.getByRole("button", { name: "Hủy bộ hồ sơ" }).click();
    await expect(page.getByText("Đã hủy bộ hồ sơ").first()).toBeVisible();

    sets = await setsOf(page, patient.id);
    expect(sets.at(-1)!.id).toBe(second.id);
    expect(sets.at(-1)!.status).toBe(2);
    const after = await slipsOf(page, patient.id);
    for (const slip of after.filter((item) => [a.id, b.id, c.id].includes(item.treatmentPlanId))) {
      expect(slip.recordSets.map((set) => set.id)).toEqual([first.body.id]);
    }

    await page.reload();
    await picker(page).click();
    const items = page.locator(".rs-picker-item");
    await expect(items.last()).toContainText(second.code);
    await expect(items.last()).toContainText("Đã hủy");
    await expect(items.last().getByRole("button", { name: /^Sửa bộ hồ sơ/ })).toHaveCount(0);

    // A cancelled set takes nothing new.
    const add = await call<{ error?: { code?: string } }>(page, SHEETS_API, {
      method: "POST",
      json: { patientId: patient.id, recordSetId: second.id, form: 1, title: "Bìa hồ sơ bệnh án" },
    });
    expect(add.status).toBe(403);
    expect(add.body.error?.code).toBe("BlueDental:Patient:0025");
  });
});
