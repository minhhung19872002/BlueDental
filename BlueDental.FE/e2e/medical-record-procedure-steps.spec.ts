import { expect, test, type Page } from "@playwright/test";
import { BRANCH2_USER, login, runId } from "./fixtures/auth";
import { cancelSheet, openRecordWithSet, SHEETS_API } from "./fixtures/medicalRecordSet";
import { call, createRunStaff, deleteStaff, firstBranchId, RUN_STAFF_PASSWORD } from "./fixtures/timekeepingStaff";

/**
 * R-1397 / F-103 — "Trình tự đã lưu" on the TRÌNH TỰ PHẪU THUẬT/ THỦ THUẬT
 * cell of "Phiếu phẫu thuật/thủ thuật" (BA 2026-12-28):
 *
 *  - a button on the cell's top right opens the list: "Tự điền" first, which
 *    empties the cell, then the saved ones, each filling it with its lines;
 *  - under the list, for whoever manages Bệnh án (admin): "Lưu" names the
 *    cell's lines; once one is picked "Xoá" and "Cập nhật" take its place;
 *  - one list for the whole system; the button never prints.
 *
 * Real stack throughout: the templates go through the API to PostgreSQL and
 * are read back with the session cookie. Nothing is intercepted.
 */

const FORM = "Phiếu phẫu thuật/thủ thuật";
const OTHER_FORM = "Bệnh án ngoại trú Răng Hàm Mặt";
const API = "/api/v1/app/medical-record-procedure-step-templates";
/** Writes Bệnh án but does not manage the list — as seeded, "Quản lý phòng khám". */
const SHEET_WRITER_ROLE = "Quản lý phòng khám";
/** The cell's printed lines, top to bottom. */
const PRINTED = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 43].map((n) => `procedure-record.text.${n}`);
const NAMING_TITLE = "Tên trình tự phẫu thuật/ thủ thuật";

interface TemplateDto {
  id: string;
  name: string;
  lines: string[];
}

function sheet(page: Page) {
  return page.frameLocator(".mr-doc-frame");
}

function blank(page: Page, id: string) {
  return sheet(page).locator(`[data-medical-record-field="${id}"]`);
}

function stepsCell(page: Page) {
  return sheet(page).locator(`td:has([data-medical-record-field="${PRINTED[0]}"])`);
}

function stepsButton(page: Page) {
  return stepsCell(page).getByRole("button", { name: "Trình tự đã lưu" });
}

function list(page: Page) {
  return page.getByRole("dialog", { name: "Trình tự đã lưu" });
}

function option(page: Page, name: string) {
  return list(page).getByRole("button", { name, exact: true });
}

function naming(page: Page) {
  return page.getByRole("dialog", { name: NAMING_TITLE });
}

/** What the cell holds, a line to each blank, the empty lines it ends on dropped. */
async function cellLines(page: Page): Promise<string[]> {
  const lines = await stepsCell(page)
    .locator('[data-medical-record-field][data-field-type="text"]')
    .evaluateAll((blanks) => blanks.map((b) => (b.textContent ?? "").replace(/\u2007/g, "").trimEnd()));
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

async function addedLines(page: Page) {
  return stepsCell(page).locator("p[data-medical-record-generated-row]").count();
}

async function createTemplate(page: Page, name: string, lines: string[]): Promise<TemplateDto> {
  const res = await call<TemplateDto>(page, API, { method: "POST", json: { name, lines } });
  expect(res.status, `create "${name}" (${JSON.stringify(res.body)})`).toBe(200);
  return res.body;
}

async function deleteTemplate(page: Page, id: string) {
  const res = await call(page, `${API}/${id}`, { method: "DELETE" });
  expect([204, 200, 404]).toContain(res.status);
}

async function templatesOf(page: Page): Promise<TemplateDto[]> {
  const res = await call<{ items: TemplateDto[] }>(page, API);
  expect(res.status).toBe(200);
  return res.body.items;
}

/** Opens a patient's Bệnh án, adds a fresh copy of `form` and returns its id. */
async function openNewSheet(page: Page, form = FORM): Promise<string> {
  await openRecordWithSet(page);
  const added = page.waitForResponse((res) => res.url().endsWith(SHEETS_API) && res.request().method() === "POST");
  await page.locator(".pd-medical-form", { hasText: form }).getByRole("button", { name: "Thêm" }).click();
  const response = await added;
  expect(response.ok()).toBeTruthy();
  await expect(sheet(page).locator("[data-medical-record-field]").first()).toBeAttached();
  return ((await response.json()) as { id: string }).id;
}

/** Opens the list and waits for the saved ones to be in it. */
async function openList(page: Page) {
  await stepsButton(page).click();
  await expect(list(page)).toBeVisible();
  await expect(list(page).locator(".mr-steps-state .ant-spin")).toHaveCount(0);
}

/** Clicks into a blank and puts the caret at its end. */
async function typeInto(page: Page, id: string, text: string) {
  await blank(page, id).click();
  await page.keyboard.press("End");
  await page.keyboard.type(text);
}

async function saveSheet(page: Page) {
  const saved = page.waitForResponse(
    (res) => /\/patient-medical-records\/[0-9a-f-]{36}$/.test(res.url()) && res.request().method() === "PUT",
  );
  await page.locator(".pd-medical-bar").getByRole("button", { name: "Lưu" }).click();
  expect((await saved).ok()).toBeTruthy();
}

async function reopenSheet(page: Page) {
  await page.reload();
  await page.locator(".pd-medical-form", { hasText: FORM }).locator(".pd-sheet-card").last().locator(".pd-sheet-open").click();
  await expect(stepsButton(page)).toBeVisible();
}

test.describe("Bệnh án — mẫu 7, Trình tự phẫu thuật/ thủ thuật đã lưu (R-1397)", () => {
  test.describe.configure({ timeout: 180_000 });

  test("the button sits on the Trình tự cell of mẫu 7 only, opens the list with Tự điền first, and never reaches paper", async ({
    page,
  }) => {
    const name = `E2E nút ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name, ["Gây tê"]);
    let sheetId = "";
    let otherId = "";
    try {
      sheetId = await openNewSheet(page);
      const button = stepsButton(page);
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute("data-tooltip", "Trình tự đã lưu");
      // One button, on the cell's top right, the first line kept clear of it.
      await expect(sheet(page).locator("[data-procedure-steps]")).toHaveCount(1);
      const cellBox = await stepsCell(page).boundingBox();
      const buttonBox = await button.boundingBox();
      const lineBox = await blank(page, PRINTED[0]).boundingBox();
      if (!cellBox || !buttonBox || !lineBox) throw new Error("cell not laid out");
      expect(cellBox.x + cellBox.width - (buttonBox.x + buttonBox.width)).toBeLessThan(12);
      expect(buttonBox.y - cellBox.y).toBeLessThan(12);
      expect(lineBox.x + lineBox.width).toBeLessThanOrEqual(buttonBox.x + 1);

      await openList(page);
      const options = list(page).locator(".mr-steps-option");
      await expect(options.first()).toHaveText("Tự điền");
      await expect(options.first()).toHaveAttribute("aria-pressed", "true");
      await expect(option(page, name)).toBeVisible();
      await expect(option(page, name)).toHaveAttribute("aria-pressed", "false");
      // Esc, a second press on the button, or a press elsewhere on the sheet closes it.
      await page.keyboard.press("Escape");
      await expect(list(page)).toBeHidden();
      await stepsButton(page).click();
      await expect(list(page)).toBeVisible();
      await stepsButton(page).click();
      await expect(list(page)).toBeHidden();
      await stepsButton(page).click();
      await expect(list(page)).toBeVisible();
      await blank(page, PRINTED[5]).click();
      await expect(list(page)).toBeHidden();

      // Printed: hidden on the sheet under print media, and not in the print copy at all.
      await page.emulateMedia({ media: "print" });
      await expect(button).toBeHidden();
      await page.emulateMedia({ media: "screen" });
      await page.evaluate(() => {
        window.print = () => undefined;
      });
      await page.locator(".pd-medical-bar").getByRole("button", { name: "In biểu mẫu" }).click();
      await expect(page.locator(".mr-print-copy > .nfc-tpl")).toHaveCount(1);
      await expect(page.locator(".mr-print-copy [data-procedure-steps]")).toHaveCount(0);
      await expect(page.locator(".mr-print-copy .nfc-medical-record-steps-tools")).toHaveCount(0);
      await expect(page.locator(".mr-print-copy .nfc-medical-record-steps-cell")).toHaveCount(0);
      await expect(page.locator(`.mr-print-copy [data-medical-record-field="${PRINTED[0]}"]`)).toHaveCount(1);
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
      // Still on the sheet once printing is over.
      await expect(stepsButton(page)).toBeVisible();

      // Another form has no such button.
      otherId = await openNewSheet(page, OTHER_FORM);
      await expect(sheet(page).locator("[data-procedure-steps]")).toHaveCount(0);
    } finally {
      if (sheetId) await cancelSheet(page, sheetId);
      if (otherId) await cancelSheet(page, otherId);
      await deleteTemplate(page, template.id);
    }
  });

  test("an admin saves the cell's lines under a name; a taken name or an empty cell is refused; Tự điền empties the cell and Ctrl+Z brings it back", async ({
    page,
  }) => {
    const run = runId();
    const taken = `E2E có sẵn ${run}`;
    const name = `E2E lưu ${run}`;
    await login(page);
    await page.goto("/patient");
    const existing = await createTemplate(page, taken, ["x"]);
    let sheetId = "";
    let savedId = "";
    try {
      sheetId = await openNewSheet(page);
      await typeInto(page, PRINTED[0], "Sát khuẩn");
      await typeInto(page, PRINTED[1], "Gây tê tại chỗ");
      await typeInto(page, PRINTED[3], "Khâu đóng");

      await openList(page);
      await expect(list(page).getByRole("button", { name: "Xoá", exact: true })).toHaveCount(0);
      await expect(list(page).getByRole("button", { name: "Cập nhật", exact: true })).toHaveCount(0);
      await list(page).getByRole("button", { name: "Lưu", exact: true }).click();
      await expect(list(page)).toBeHidden();
      const dialog = naming(page);
      await expect(dialog).toBeVisible();
      const input = dialog.getByPlaceholder("Nhập tên trình tự phẫu thuật/ thủ thuật");
      await expect(input).toBeFocused();
      const save = dialog.getByRole("button", { name: "Lưu" });
      await expect(save).toBeDisabled();
      await input.fill("   ");
      await expect(save).toBeDisabled();
      await expect(dialog.getByText("Vui lòng nhập tên trình tự.")).toBeVisible();

      // The same name as another, in other case and with spaces round it: refused, the dialog stays.
      await input.fill(`  ${taken.toUpperCase()} `);
      const refused = page.waitForResponse((res) => res.url().endsWith(API) && res.request().method() === "POST");
      await save.click();
      expect((await refused).status()).toBeGreaterThanOrEqual(400);
      await expect(page.getByText(`Đã có trình tự phẫu thuật/ thủ thuật tên "${taken.toUpperCase()}".`).first()).toBeVisible();
      await expect(dialog).toBeVisible();

      await input.fill(name);
      const created = page.waitForResponse((res) => res.url().endsWith(API) && res.request().method() === "POST");
      await input.press("Enter");
      const response = await created;
      expect(response.status()).toBe(200);
      savedId = ((await response.json()) as TemplateDto).id;
      await expect(dialog).toBeHidden();
      await expect(page.getByText(`Đã lưu trình tự "${name}"`).first()).toBeVisible();
      // Kept line by line, the empty line between kept, the empty ones it ended on not.
      const stored = (await templatesOf(page)).find((item) => item.id === savedId);
      expect(stored?.name).toBe(name);
      expect(stored?.lines).toEqual(["Sát khuẩn", "Gây tê tại chỗ", "", "Khâu đóng"]);

      // Now tied to it: Xoá and Cập nhật in place of Lưu.
      await openList(page);
      await expect(option(page, name)).toHaveAttribute("aria-pressed", "true");
      await expect(list(page).locator(".mr-steps-option").first()).toHaveAttribute("aria-pressed", "false");
      await expect(list(page).getByRole("button", { name: "Lưu", exact: true })).toHaveCount(0);
      await expect(list(page).getByRole("button", { name: "Xoá", exact: true })).toBeVisible();
      await expect(list(page).getByRole("button", { name: "Cập nhật", exact: true })).toBeVisible();

      // Tự điền: the cell is empty at once, no question asked; the list stays for an admin, back to Lưu.
      await list(page).getByRole("button", { name: "Tự điền", exact: true }).click();
      await expect.poll(() => cellLines(page)).toEqual([]);
      await expect(list(page)).toBeVisible();
      await expect(list(page).locator(".mr-steps-option").first()).toHaveAttribute("aria-pressed", "true");
      await expect(list(page).getByRole("button", { name: "Lưu", exact: true })).toBeVisible();
      await expect(list(page).getByRole("button", { name: "Xoá", exact: true })).toHaveCount(0);

      // Nothing written: Lưu says so and asks no name.
      const posts: string[] = [];
      page.on("request", (req) => {
        if (req.url().endsWith(API) && req.method() === "POST") posts.push(req.url());
      });
      await list(page).getByRole("button", { name: "Lưu", exact: true }).click();
      await expect(page.getByText("Chưa có nội dung trình tự phẫu thuật/ thủ thuật để lưu.").first()).toBeVisible();
      await expect(naming(page)).toHaveCount(0);
      expect(posts).toEqual([]);

      // Ctrl+Z on the sheet takes the clearing back.
      await blank(page, PRINTED[8]).click();
      await expect(list(page)).toBeHidden();
      await page.keyboard.press("Control+z");
      await expect.poll(() => cellLines(page)).toEqual(["Sát khuẩn", "Gây tê tại chỗ", "", "Khâu đóng"]);
      await page.keyboard.press("Control+y");
      await expect.poll(() => cellLines(page)).toEqual([]);

      // Hủy on the name dialog saves nothing.
      await typeInto(page, PRINTED[0], "Nháp");
      await openList(page);
      await list(page).getByRole("button", { name: "Lưu", exact: true }).click();
      await naming(page).getByPlaceholder("Nhập tên trình tự phẫu thuật/ thủ thuật").fill(`${name} huỷ`);
      await naming(page).getByRole("button", { name: "Huỷ" }).click();
      await expect(naming(page)).toBeHidden();
      expect((await templatesOf(page)).some((item) => item.name === `${name} huỷ`)).toBe(false);
      expect(posts).toEqual([]);
    } finally {
      if (sheetId) await cancelSheet(page, sheetId);
      if (savedId) await deleteTemplate(page, savedId);
      await deleteTemplate(page, existing.id);
    }
  });

  test("picking fills the cell, past its eleven lines too; Cập nhật keeps a new name and the lines as they are; Xoá asks first; the sheet keeps it all after Lưu", async ({
    page,
  }) => {
    test.slow();
    const run = runId();
    const longName = `E2E dài ${run}`;
    const shortName = `E2E ngắn ${run}`;
    const renamed = `E2E đổi tên ${run}`;
    const long = Array.from({ length: 13 }, (_, at) => `Bước ${at + 1}`);
    await login(page);
    await page.goto("/patient");
    const longTemplate = await createTemplate(page, longName, long);
    const shortTemplate = await createTemplate(page, shortName, ["Một", "Hai"]);
    let sheetId = "";
    try {
      sheetId = await openNewSheet(page);
      await typeInto(page, PRINTED[0], "Đang viết dở");

      // Thirteen lines: the eleven printed, two added under them.
      await openList(page);
      await option(page, longName).click();
      await expect.poll(() => cellLines(page)).toEqual(long);
      expect(await addedLines(page)).toBe(2);
      await expect(blank(page, PRINTED[10])).toHaveText("Bước 11");

      // Two lines: the added ones go, the rest are emptied.
      await option(page, shortName).click();
      await expect.poll(() => cellLines(page)).toEqual(["Một", "Hai"]);
      expect(await addedLines(page)).toBe(0);
      await expect(option(page, shortName)).toHaveAttribute("aria-pressed", "true");
      await expect(option(page, longName)).toHaveAttribute("aria-pressed", "false");

      // Each pick is one step back with Ctrl+Z.
      await blank(page, PRINTED[9]).click();
      await page.keyboard.press("Control+z");
      await expect.poll(() => cellLines(page)).toEqual(long);
      expect(await addedLines(page)).toBe(2);
      await page.keyboard.press("Control+z");
      await expect.poll(() => cellLines(page)).toEqual(["Đang viết dở"]);

      // Picked again, then changed by hand, then Cập nhật with a new name.
      await openList(page);
      await option(page, longName).click();
      await expect.poll(() => cellLines(page)).toEqual(long);
      await typeInto(page, PRINTED[0], " có sửa");
      await openList(page);
      await expect(option(page, longName)).toHaveAttribute("aria-pressed", "true");
      await list(page).getByRole("button", { name: "Cập nhật", exact: true }).click();
      const dialog = naming(page);
      const input = dialog.getByPlaceholder("Nhập tên trình tự phẫu thuật/ thủ thuật");
      await expect(input).toHaveValue(longName);
      // Taken by the other one: refused.
      await input.fill(shortName.toLowerCase());
      const clash = page.waitForResponse((res) => res.url().endsWith(`${API}/${longTemplate.id}`) && res.request().method() === "PUT");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      expect((await clash).status()).toBeGreaterThanOrEqual(400);
      await expect(dialog).toBeVisible();
      await input.fill(renamed);
      const updated = page.waitForResponse((res) => res.url().endsWith(`${API}/${longTemplate.id}`) && res.request().method() === "PUT");
      await dialog.getByRole("button", { name: "Lưu" }).click();
      expect((await updated).status()).toBe(200);
      await expect(dialog).toBeHidden();
      await expect(page.getByText(`Đã cập nhật trình tự "${renamed}"`).first()).toBeVisible();
      const afterUpdate = (await templatesOf(page)).find((item) => item.id === longTemplate.id);
      expect(afterUpdate?.name).toBe(renamed);
      expect(afterUpdate?.lines).toEqual(["Bước 1 có sửa", ...long.slice(1)]);
      await openList(page);
      await expect(option(page, renamed)).toHaveAttribute("aria-pressed", "true");
      await expect(list(page).locator(".mr-steps-option", { hasText: longName })).toHaveCount(0);

      // Xoá asks first; Huỷ keeps it.
      await list(page).getByRole("button", { name: "Xoá", exact: true }).click();
      const confirm = page.getByRole("dialog").filter({ hasText: `Xoá trình tự "${renamed}"?` });
      await expect(confirm).toBeVisible();
      await expect(confirm.getByText("Nội dung đã điền trên phiếu vẫn giữ nguyên.")).toBeVisible();
      await confirm.getByRole("button", { name: "Huỷ" }).click();
      await expect(confirm).toBeHidden();
      expect((await templatesOf(page)).some((item) => item.id === longTemplate.id)).toBe(true);

      await openList(page);
      await list(page).getByRole("button", { name: "Xoá", exact: true }).click();
      const deleted = page.waitForResponse((res) => res.url().endsWith(`${API}/${longTemplate.id}`) && res.request().method() === "DELETE");
      await confirm.getByRole("button", { name: "Xoá" }).click();
      expect((await deleted).ok()).toBeTruthy();
      await expect(confirm).toBeHidden();
      await expect(page.getByText(`Đã xoá trình tự "${renamed}"`).first()).toBeVisible();
      expect((await templatesOf(page)).some((item) => item.id === longTemplate.id)).toBe(false);
      // The sheet keeps its text; the list is tied to nothing again.
      await expect.poll(() => cellLines(page)).toEqual(["Bước 1 có sửa", ...long.slice(1)]);
      await openList(page);
      await expect(list(page).locator(".mr-steps-option", { hasText: renamed })).toHaveCount(0);
      await expect(list(page).locator(".mr-steps-option").first()).toHaveAttribute("aria-pressed", "true");
      await expect(list(page).getByRole("button", { name: "Lưu", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");

      // The sheet's own Lưu keeps the thirteen lines, in order, after a reload.
      await saveSheet(page);
      await reopenSheet(page);
      await expect.poll(() => cellLines(page)).toEqual(["Bước 1 có sửa", ...long.slice(1)]);
      expect(await addedLines(page)).toBe(2);
      await openList(page);
      await expect(list(page).locator(".mr-steps-option").first()).toHaveAttribute("aria-pressed", "true");

      // Filled and not saved: a reload brings back what was saved.
      await option(page, shortName).click();
      await expect.poll(() => cellLines(page)).toEqual(["Một", "Hai"]);
      await reopenSheet(page);
      await expect.poll(() => cellLines(page)).toEqual(["Bước 1 có sửa", ...long.slice(1)]);
    } finally {
      if (sheetId) await cancelSheet(page, sheetId);
      await deleteTemplate(page, longTemplate.id);
      await deleteTemplate(page, shortTemplate.id);
    }
  });

  test("whoever does not manage Bệnh án only picks one: no Lưu, Xoá or Cập nhật, and the server refuses them", async ({
    browser,
    page,
  }) => {
    test.slow();
    const name = `E2E bác sĩ ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name, ["Bước một", "Bước hai"]);
    const run = runId();
    const writer = await createRunStaff(page, await firstBranchId(page), run, { roleNames: [SHEET_WRITER_ROLE] });

    const doctorContext = await browser.newContext();
    const doctor = await doctorContext.newPage();
    let sheetId = "";
    try {
      await login(doctor, { userName: `tk-e2e-${run}`, password: RUN_STAFF_PASSWORD });
      await doctor.goto("/patient");

      expect((await templatesOf(doctor)).some((item) => item.id === template.id)).toBe(true);
      expect((await call(doctor, API, { method: "POST", json: { name: `${name} 2`, lines: ["a"] } })).status).toBe(403);
      expect((await call(doctor, `${API}/${template.id}`, { method: "PUT", json: { name: `${name} 3`, lines: ["a"] } })).status).toBe(403);
      expect((await call(doctor, `${API}/${template.id}`, { method: "DELETE" })).status).toBe(403);
      const still = (await templatesOf(page)).find((item) => item.id === template.id);
      expect(still?.name).toBe(name);
      expect(still?.lines).toEqual(["Bước một", "Bước hai"]);

      sheetId = await openNewSheet(doctor);
      await typeInto(doctor, PRINTED[0], "Tay");
      await openList(doctor);
      await expect(list(doctor).locator(".mr-steps-foot")).toHaveCount(0);
      await expect(list(doctor).getByRole("button", { name: "Lưu", exact: true })).toHaveCount(0);
      // A pick fills the cell and closes the list: there is nothing else to do in it.
      await option(doctor, name).click();
      await expect(list(doctor)).toBeHidden();
      await expect.poll(() => cellLines(doctor)).toEqual(["Bước một", "Bước hai"]);
      await openList(doctor);
      await expect(option(doctor, name)).toHaveAttribute("aria-pressed", "true");
      await expect(list(doctor).getByRole("button", { name: "Xoá", exact: true })).toHaveCount(0);
      await expect(list(doctor).getByRole("button", { name: "Cập nhật", exact: true })).toHaveCount(0);
      await list(doctor).getByRole("button", { name: "Tự điền", exact: true }).click();
      await expect(list(doctor)).toBeHidden();
      await expect.poll(() => cellLines(doctor)).toEqual([]);
      // And may keep it on the sheet.
      await openList(doctor);
      await option(doctor, name).click();
      await saveSheet(doctor);
    } finally {
      if (sheetId) await cancelSheet(doctor, sheetId);
      await doctorContext.close();
      await deleteStaff(page, writer.id);
      await deleteTemplate(page, template.id);
    }
  });

  test("the API refuses bad names, taken names, empty or oversized lines, and tidies what it keeps", async ({ page }) => {
    const name = `E2E API ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name, ["a"]);
    const made: string[] = [];
    try {
      const post = (json: unknown) => call<TemplateDto>(page, API, { method: "POST", json });
      const code = (res: { body: { error?: { code?: string } } }) => res.body.error?.code;

      // Names: taken (other case, spaces round it), blank, too long.
      expect(code(await post({ name, lines: ["b"] }))).toBe("BlueDental:Patient:0046");
      expect(code(await post({ name: `  ${name.toUpperCase()}  `, lines: ["b"] }))).toBe("BlueDental:Patient:0046");
      for (const bad of ["", "   ", "x".repeat(129)]) {
        expect(code(await post({ name: bad, lines: ["b"] })), `name of ${bad.length}`).toBe("BlueDental:Patient:0045");
      }
      expect((await post({ lines: ["b"] })).status).toBeGreaterThanOrEqual(400);

      // Lines: none, only empty ones, too many, one too long.
      expect(code(await post({ name: `${name} 2`, lines: [] }))).toBe("BlueDental:Patient:0047");
      expect(code(await post({ name: `${name} 2`, lines: ["", "   "] }))).toBe("BlueDental:Patient:0047");
      expect(code(await post({ name: `${name} 2`, lines: Array.from({ length: 201 }, () => "x") }))).toBe(
        "BlueDental:Patient:0048",
      );
      expect(code(await post({ name: `${name} 2`, lines: ["x".repeat(2001)] }))).toBe("BlueDental:Patient:0048");
      expect((await templatesOf(page)).some((item) => item.name === `${name} 2`)).toBe(false);

      // At the limits it is kept: a 128-character name, 200 lines of 2000.
      const longest = await post({
        name: `${name} ${"y".repeat(128 - name.length - 1)}`,
        lines: Array.from({ length: 200 }, () => "z".repeat(2000)),
      });
      expect(longest.status).toBe(200);
      made.push(longest.body.id);

      // Kept tidy: the name trimmed, a break inside a line a space, trailing spaces and empty lines dropped.
      const tidy = await post({ name: `  ${name} gọn  `, lines: ["  Một  ", "Hai\r\nba", "", "Bốn", " ", ""] });
      expect(tidy.status).toBe(200);
      made.push(tidy.body.id);
      expect(tidy.body.name).toBe(`${name} gọn`);
      expect(tidy.body.lines).toEqual(["  Một", "Hai  ba", "", "Bốn"]);

      // Update: a taken name, a blank one, its own in other case, one that is gone.
      const clash = await call(page, `${API}/${tidy.body.id}`, { method: "PUT", json: { name: name.toLowerCase(), lines: ["c"] } });
      expect(code(clash)).toBe("BlueDental:Patient:0046");
      const blankName = await call(page, `${API}/${tidy.body.id}`, { method: "PUT", json: { name: " ", lines: ["c"] } });
      expect(code(blankName)).toBe("BlueDental:Patient:0045");
      const noLines = await call(page, `${API}/${tidy.body.id}`, { method: "PUT", json: { name: `${name} gọn`, lines: [""] } });
      expect(code(noLines)).toBe("BlueDental:Patient:0047");
      const unchanged = (await templatesOf(page)).find((item) => item.id === tidy.body.id);
      expect(unchanged?.name).toBe(`${name} gọn`);
      expect(unchanged?.lines).toEqual(["  Một", "Hai  ba", "", "Bốn"]);
      const same = await call<TemplateDto>(page, `${API}/${tidy.body.id}`, {
        method: "PUT",
        json: { name: `${name} GỌN`, lines: ["Mới"] },
      });
      expect(same.status).toBe(200);
      expect(same.body.name).toBe(`${name} GỌN`);
      expect(same.body.lines).toEqual(["Mới"]);

      // Deleted: gone from the list, its name free again, and nothing more to do to it.
      await deleteTemplate(page, tidy.body.id);
      expect((await templatesOf(page)).some((item) => item.id === tidy.body.id)).toBe(false);
      expect((await call(page, `${API}/${tidy.body.id}`, { method: "PUT", json: { name: "x", lines: ["x"] } })).status).toBe(404);
      expect((await call(page, `${API}/${tidy.body.id}`, { method: "DELETE" })).status).toBe(404);
      const reused = await post({ name: `${name} GỌN`, lines: ["Lại"] });
      expect(reused.status).toBe(200);
      made.push(reused.body.id);
    } finally {
      for (const id of made) await deleteTemplate(page, id);
      await deleteTemplate(page, template.id);
    }
  });

  test("the list is one for the whole system: another branch sees the same trình tự", async ({ browser, page }) => {
    const name = `E2E chi nhánh ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name, ["Chung"]);
    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    try {
      await login(other, BRANCH2_USER);
      await other.goto("/patient");
      const listed = (await templatesOf(other)).find((item) => item.id === template.id);
      expect(listed?.lines).toEqual(["Chung"]);
    } finally {
      await otherContext.close();
      await deleteTemplate(page, template.id);
    }
  });

  test("a signed-out request cannot list or change the trình tự", async ({ playwright, baseURL }) => {
    const anonymous = await playwright.request.newContext({ baseURL });
    const id = crypto.randomUUID();
    expect((await anonymous.get(API)).status()).toBe(401);
    expect((await anonymous.post(API, { data: { name: "x", lines: ["x"] } })).status()).toBeGreaterThanOrEqual(400);
    expect((await anonymous.delete(`${API}/${id}`)).status()).toBeGreaterThanOrEqual(400);
    await anonymous.dispose();
  });
});
