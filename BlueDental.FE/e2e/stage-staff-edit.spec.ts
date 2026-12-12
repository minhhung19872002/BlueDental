import { expect, test, type Locator, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { call, clinicToday, STAGES, type Paged } from "./fixtures/laboApi";
import { openStageDialog } from "./fixtures/stageDialog";
import { clinicDay, freshLine, postDated } from "./fixtures/stageDateLock";

/**
 * Bác sĩ, Phụ tá and Bác sĩ hỗ trợ on a LỊCH SỬ ĐIỀU TRỊ row (BA 2026-12-12,
 * R-1386: "Cho sửa bác sĩ, phụ tá / Hoàn thành thì không cho sửa nội dung điều
 * trị, bác sĩ, phụ tá, ghi chú").
 *
 * - A pencil beside the names opens three pickers: staff not OFF on the row's
 *   Ngày điều trị, plus whoever the row names now, always.
 * - Every edit lands in "Lịch sử chỉnh sửa" (action 3, Sửa công đoạn).
 * - Hoàn thành ticked shuts the content, the doctors and Ghi chú — admin too,
 *   on screen and on the server (BlueDental:Treatment:0069); un-ticking opens
 *   them again. A continued row that is not finished stays open.
 *
 * Real stack: real login, real API, real PostgreSQL — nothing is intercepted.
 */

const LOCKED = "BlueDental:Treatment:0069";
const STAFF_PENCIL = "Sửa bác sĩ, phụ tá";
const NOTE_PENCIL = "Sửa ghi chú";
const REMARK_PENCIL = "Sửa cột Ghi chú";

interface Staff {
  id: string;
  userName: string;
  fullName: string;
}

interface StageView {
  id: string;
  note: string | null;
  remark: string | null;
  staffId: string;
  staffName: string | null;
  subStaffId: string | null;
  subStaffName: string | null;
  secondStaffId: string | null;
  secondStaffName: string | null;
  completedAt: string | null;
  isSuperseded: boolean;
}

const row = (page: Page, stageId: string) => page.locator(`.pd-stage-histrow[data-stage-id="${stageId}"]`);

async function readStage(page: Page, branchId: string, id: string): Promise<StageView> {
  const res = await call<StageView>(page, `${STAGES}/${id}`, { branchId });
  expect(res.status, res.text).toBe(200);
  return res.body as StageView;
}

/** Active staff of one role (1 Bác sĩ, 2 Phụ tá / Y sĩ) not OFF today. */
async function workingToday(page: Page, branchId: string, role: 1 | 2): Promise<Staff[]> {
  const res = await call<Paged<Staff>>(
    page,
    `/api/v1/app/staff?MaxResultCount=1000&IsActive=true&AvailableOn=${clinicToday()}&Role=${role}`,
    { branchId },
  );
  expect(res.status, res.text).toBe(200);
  return res.body.items!;
}

/** Opens a picker, searches by user name and picks the person. */
async function pick(page: Page, picker: Locator, staff: Staff): Promise<void> {
  await picker.click();
  await page.keyboard.type(staff.userName);
  const option = page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${staff.fullName}"]`);
  await expect(option).toBeVisible({ timeout: 10_000 });
  await option.click();
}

async function saveStaff(page: Page, target: Locator): Promise<void> {
  const saved = page.waitForResponse((res) => res.url().endsWith("/staff") && res.request().method() === "PUT");
  await target.locator(".pd-stage-staffedit").getByRole("button", { name: "Lưu" }).click();
  expect((await saved).status()).toBe(200);
  await expect(target.locator(".pd-stage-staffedit")).toHaveCount(0);
}

function expectLocked(reply: { status: number; text: string }): void {
  expect(reply.status, reply.text).toBeGreaterThanOrEqual(400);
  expect(reply.status, reply.text).toBeLessThan(500);
  expect(reply.text).toContain(LOCKED);
}

test.describe("LỊCH SỬ ĐIỀU TRỊ — sửa bác sĩ, phụ tá (R-1386)", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1700, height: 950 });
    await login(page);
  });

  test("the pencil changes Bác sĩ, Phụ tá and Bác sĩ hỗ trợ, keeps the current one on offer, clears Phụ tá, and logs each edit", async ({
    page,
  }) => {
    const line = await freshLine(page, { teeth: [36] });
    const stageId = await postDated(page, line, [36], clinicDay(0));
    const before = await readStage(page, line.branchId, stageId);

    const dentists = (await workingToday(page, line.branchId, 1)).filter((s) => s.id !== before.staffId);
    const assistants = await workingToday(page, line.branchId, 2);
    expect(dentists.length, "two other dentists working today").toBeGreaterThanOrEqual(2);
    expect(assistants.length, "a Phụ tá working today").toBeGreaterThanOrEqual(1);
    const [doctor, helper] = dentists;
    const assistant = assistants.find((s) => s.id !== doctor.id && s.id !== helper.id)!;

    await openStageDialog(page, line);
    const target = row(page, stageId);
    await target.getByRole("button", { name: STAFF_PENCIL }).click();
    const edit = target.locator(".pd-stage-staffedit");
    const doctorPicker = edit.getByRole("combobox", { name: "Bác sĩ", exact: true });

    // The three pickers run the cell's full width, one under the other, each
    // label on its own box — an empty one too (owner 2026-12-12: label and
    // field were not level, the empty Phụ tá shrank to its icon on the right).
    const boxes = await edit.locator(".floating-field > .ant-select").evaluateAll((all) =>
      all.map((el) => {
        const box = el.getBoundingClientRect();
        return { x: Math.round(box.x), width: Math.round(box.width), top: Math.round(box.top) };
      }),
    );
    expect(boxes).toHaveLength(3);
    const cell = (await edit.boundingBox())!;
    for (const box of boxes) {
      expect(box.x).toBe(boxes[0].x);
      expect(box.width).toBe(boxes[0].width);
    }
    expect(boxes[0].width).toBeGreaterThan(cell.width - 4);
    const labels = await edit.locator(".floating-field-label").evaluateAll((all) =>
      all.map((el) => Math.round(el.getBoundingClientRect().x)),
    );
    for (const [i, x] of labels.entries()) {
      expect(x - boxes[i].x).toBeGreaterThanOrEqual(8);
      expect(x - boxes[i].x).toBeLessThanOrEqual(40);
    }
    await edit.screenshot({ path: test.info().outputPath("staff-edit.png") });

    // The person the row names now is offered, even while another is typed for.
    // Off today it is the row's own name; working, the list's — either reads.
    const shown = (await workingToday(page, line.branchId, 1)).find((s) => s.id === before.staffId)?.fullName;
    await doctorPicker.click();
    await expect(
      page.locator(
        `.ant-select-dropdown:visible .ant-select-item-option[title="${shown ?? before.staffName}"]`,
      ),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await pick(page, doctorPicker, doctor);
    await pick(page, edit.getByRole("combobox", { name: "Phụ tá" }), assistant);
    await pick(page, edit.getByRole("combobox", { name: "Bác sĩ hỗ trợ" }), helper);
    await saveStaff(page, target);
    await expect(page.getByText("Đã lưu bác sĩ, phụ tá")).toBeVisible();

    let stored = await readStage(page, line.branchId, stageId);
    expect(stored.staffId).toBe(doctor.id);
    expect(stored.subStaffId).toBe(assistant.id);
    expect(stored.secondStaffId).toBe(helper.id);
    expect(stored.note).toBe(before.note);
    const names = target.locator(".pd-stage-notemeta");
    await expect(names).toContainText(`Bác sĩ: ${stored.staffName}`);
    await expect(names).toContainText(`Phụ tá: ${stored.subStaffName}`);
    await expect(names).toContainText(`Bác sĩ hỗ trợ: ${stored.secondStaffName}`);

    // ── After a reload the names hold; then Phụ tá is cleared ──────────────
    await page.reload();
    await openStageDialog(page, line);
    await expect(names).toContainText(`Phụ tá: ${stored.subStaffName}`);
    await target.getByRole("button", { name: STAFF_PENCIL }).click();
    const assistantField = edit.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: "Phụ tá" }) });
    await assistantField.hover();
    await assistantField.locator(".ant-select-clear").click();
    await saveStaff(page, target);
    stored = await readStage(page, line.branchId, stageId);
    expect(stored.subStaffId).toBeNull();
    expect(stored.secondStaffId).toBe(helper.id);
    await expect(names).not.toContainText("Phụ tá:");

    // ── Hủy leaves everything as it was, and sends nothing ─────────────────
    await target.getByRole("button", { name: STAFF_PENCIL }).click();
    await edit.getByRole("button", { name: "Hủy" }).click();
    await expect(edit).toHaveCount(0);

    // ── Both edits are in Lịch sử chỉnh sửa ────────────────────────────────
    const log = await call<{ action: number }[]>(page, `${STAGES}/change-logs?treatmentId=${line.planId}`, {
      branchId: line.branchId,
    });
    expect(log.status, log.text).toBe(200);
    expect((log.body as { action: number }[]).map((one) => one.action)).toEqual([3, 3]);
  });

  test("Hoàn thành locks content, doctors and Ghi chú — on screen and on the server; un-ticking opens them, a continued row stays open", async ({
    page,
  }) => {
    const line = await freshLine(page, { teeth: [46] });
    const stageId = await postDated(page, line, [46], clinicDay(0));
    const before = await readStage(page, line.branchId, stageId);
    const [other] = (await workingToday(page, line.branchId, 1)).filter((s) => s.id !== before.staffId);

    const completed = await call(page, `${STAGES}/${stageId}/complete`, { method: "POST", branchId: line.branchId });
    expect(completed.status, completed.text).toBe(200);

    await openStageDialog(page, line);
    const target = row(page, stageId);
    const done = target.getByRole("checkbox", { name: "Hoàn thành" });
    await expect(done).toBeChecked();
    for (const name of [STAFF_PENCIL, NOTE_PENCIL, REMARK_PENCIL]) {
      await expect(target.getByRole("button", { name })).toHaveCount(0);
    }

    // The server refuses all three, admin as it is.
    const options = { method: "PUT" as const, branchId: line.branchId };
    expectLocked(await call(page, `${STAGES}/${stageId}/note`, { ...options, json: { note: "không được" } }));
    expectLocked(await call(page, `${STAGES}/${stageId}/remark`, { ...options, json: { remark: "không được" } }));
    expectLocked(
      await call(page, `${STAGES}/${stageId}/staff`, {
        ...options,
        json: { staffId: other.id, subStaffId: null, secondStaffId: null },
      }),
    );
    const untouched = await readStage(page, line.branchId, stageId);
    expect(untouched.note).toBe(before.note);
    expect(untouched.remark).toBeNull();
    expect(untouched.staffId).toBe(before.staffId);

    // ── Un-ticked: the pencils are back and a doctor change goes through ───
    await done.click();
    await expect(page.getByText("Đã mở lại công đoạn")).toBeVisible();
    await expect(done).not.toBeChecked();
    for (const name of [STAFF_PENCIL, NOTE_PENCIL, REMARK_PENCIL]) {
      await expect(target.getByRole("button", { name })).toHaveCount(1);
    }
    await target.getByRole("button", { name: STAFF_PENCIL }).click();
    await pick(page, target.getByRole("combobox", { name: "Bác sĩ", exact: true }), other);
    await saveStaff(page, target);
    expect((await readStage(page, line.branchId, stageId)).staffId).toBe(other.id);

    // ── Continued but not finished: the old row stays open ─────────────────
    const continued = await call<{ id: string }>(page, `${STAGES}/${stageId}/continue`, {
      method: "POST",
      branchId: line.branchId,
      json: { staffId: other.id, note: `e2e lần 2 ${runId()}`, serviceItemIds: [], toothCodes: [46] },
    });
    expect(continued.status, continued.text).toBe(200);
    await openStageDialog(page, line);
    await expect(target).toHaveAttribute("data-superseded", "true");
    await target.getByRole("button", { name: STAFF_PENCIL }).click();
    const third = (await workingToday(page, line.branchId, 1)).find((s) => s.id !== other.id)!;
    await pick(page, target.getByRole("combobox", { name: "Bác sĩ", exact: true }), third);
    await saveStaff(page, target);
    const after = await readStage(page, line.branchId, stageId);
    expect(after.isSuperseded).toBe(true);
    expect(after.staffId).toBe(third.id);
  });
});
