import { expect, test, type Page } from "@playwright/test";
import { BRANCH2_USER, login, runId } from "./fixtures/auth";
import { cancelSheet, openRecordWithSet } from "./fixtures/medicalRecordSet";
import { call, createRunStaff, deleteStaff, firstBranchId, RUN_STAFF_PASSWORD } from "./fixtures/timekeepingStaff";

/**
 * R-1395 / F-102 — the drawing pad of "Phiếu phẫu thuật/thủ thuật":
 *
 *  - "Tải ảnh lên" puts an image from the computer on the page as a picture
 *    with a frame, as in Paint: dragged to move, sized from its handles,
 *    turned from the knob, flipped from the bar under it;
 *  - "Mẫu đã lưu": one list for the whole system. Whoever manages Bệnh án
 *    (admin) saves, updates ("Cập nhật mẫu"), renames and deletes; a doctor
 *    only picks one.
 *  - R-1398: the saved templates sit in two tabs, Trái and Phải (every one
 *    from before is in Trái), each in its own order, which the admin drags
 *    into place; a new one goes on top of the tab it is saved into.
 *
 * Real stack throughout: the templates go through the API to PostgreSQL and
 * blob storage and are read back with the session cookie. Nothing is
 * intercepted.
 */

const FORM = "Phiếu phẫu thuật/thủ thuật";
const TEMPLATES_API = "/api/v1/app/medical-record-drawing-templates";
/**
 * Writes Bệnh án (read, create, update) but does not manage templates — as
 * seeded, "Quản lý phòng khám"; patientMedicalRecord.manage is the admin's alone.
 */
const SHEET_WRITER_ROLE = "Quản lý phòng khám";

/** The drawing page, as the dialog lays it out: 1002 × 657 page pixels. */
const PAGE_WIDTH = 1002;
const PAGE_HEIGHT = 657;
/** How far above the picture's top side its knob sits, in screen pixels. */
const KNOB_GAP = 30;

const RED = "255,0,0";
const BLUE = "0,0,255";

const LEFT = 1;
const RIGHT = 2;

interface TemplateDto {
  id: string;
  name: string;
  imageUrl: string;
  side: number;
  ordering: number;
}

function sheet(page: Page) {
  return page.frameLocator(".mr-doc-frame");
}

function drawingCell(page: Page) {
  return sheet(page).locator('[data-medical-record-field="procedure-record.diagram"]');
}

function drawingDialog(page: Page) {
  return page.getByRole("dialog", { name: "Vẽ lược đồ phẫu thuật/thủ thuật" });
}

function editingCard(page: Page) {
  return drawingDialog(page).getByRole("region", { name: "Đang sửa mẫu" });
}

function templateButton(page: Page, name: string) {
  return drawingDialog(page).getByRole("button", { name: `Dùng mẫu ${name}`, exact: true });
}

/** Opens a patient's Bệnh án, adds a fresh copy of the form and returns its id. */
async function openNewSheet(page: Page): Promise<string> {
  await openRecordWithSet(page);
  const added = page.waitForResponse(
    (res) => res.url().endsWith("/api/v1/app/patient-medical-records") && res.request().method() === "POST",
  );
  await page.locator(".pd-medical-form", { hasText: FORM }).getByRole("button", { name: "Thêm" }).click();
  const response = await added;
  expect(response.ok()).toBeTruthy();
  await expect(drawingCell(page)).toBeAttached();
  return ((await response.json()) as { id: string }).id;
}

/** Opens the drawing dialog and waits for the saved templates to have been read. */
async function openDrawing(page: Page) {
  const listed = page.waitForResponse((res) => res.url().includes(TEMPLATES_API) && res.request().method() === "GET");
  await sheet(page).getByRole("button", { name: "Vẽ lược đồ" }).click();
  await expect(drawingDialog(page)).toBeVisible();
  expect((await listed).ok()).toBeTruthy();
}

async function pageBox(page: Page) {
  const box = await page.getByRole("img", { name: "Vùng vẽ lược đồ" }).boundingBox();
  if (!box) throw new Error("drawing page is not on screen");
  return box;
}

/** A spot on screen from a spot of the drawing page in page pixels. */
async function screenAt(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await pageBox(page);
  return [box.x + (x / PAGE_WIDTH) * box.width, box.y + (y / PAGE_HEIGHT) * box.height];
}

/** Drags the mouse on screen in small steps, so the pad sees a real gesture. */
async function dragScreen(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) {
    const t = step / 10;
    await page.mouse.move(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
  }
  await page.mouse.up();
}

/** Picks a template up by its grip, carries it a little way and puts it back down where it was. */
async function wiggleTemplate(page: Page, name: string) {
  await drawingDialog(page)
    .getByRole("button", { name: `Dùng mẫu ${name}`, exact: true })
    .hover();
  const grip = await gripOf(page, name).boundingBox();
  if (!grip) throw new Error("template not on screen");
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const offset of [10, 25, 40, 25, 10, 0]) await page.mouse.move(x, y + offset);
  await page.mouse.up();
}

/** Drags across the drawing page, from and to fractions of its size. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = await pageBox(page);
  const at = ([x, y]: [number, number]): [number, number] => [box.x + box.width * x, box.y + box.height * y];
  await dragScreen(page, at(from), at(to));
}

/** The colour at a spot of the drawing page, in page pixels; "" when bare. */
async function colourAt(page: Page, x: number, y: number): Promise<string> {
  return page.evaluate(
    ([px, py]) => {
      const canvas = document.querySelector<HTMLCanvasElement>(".sketch-canvas:not(.sketch-canvas--input)");
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return "";
      const scale = canvas.width / 1002;
      const [r, g, b, a] = ctx.getImageData(Math.round(px * scale), Math.round(py * scale), 1, 1).data;
      return a ? `${r},${g},${b}` : "";
    },
    [x, y],
  );
}

/** A PNG made in the browser: its left half red, its right half blue. */
async function twoColourPng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(0, 0, w / 2, h);
      ctx.fillStyle = "#0000ff";
      ctx.fillRect(w / 2, 0, w / 2, h);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    [width, height],
  );
  return Buffer.from(base64, "base64");
}

async function uploadImage(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await drawingDialog(page).locator('input[type="file"]').setInputFiles(file);
}

/** A short hash of the bytes a URL serves, read with the session cookie. */
async function bytesOf(page: Page, url: string): Promise<{ status: number; hash: string }> {
  return page.evaluate(async (src) => {
    const res = await fetch(src, { credentials: "include", cache: "no-store" });
    if (!res.ok) return { status: res.status, hash: "" };
    const digest = await crypto.subtle.digest("SHA-256", await res.arrayBuffer());
    return {
      status: res.status,
      hash: Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join(""),
    };
  }, url);
}

type Body = "png" | "fake-png" | "over-limit" | "none";

/**
 * A multipart request to the templates API from inside the logged-in page —
 * cookie session plus the antiforgery header, as the app sends it.
 */
async function multipart(
  page: Page,
  request: { method: "POST" | "PUT"; url: string; name?: string; side?: string; body: Body },
): Promise<{ status: number; code?: string; template?: TemplateDto }> {
  return page.evaluate(async ({ method, url, name, side, body }) => {
    const xsrf = document.cookie
      .split("; ")
      .find((c) => c.startsWith("XSRF-TOKEN="))
      ?.substring("XSRF-TOKEN=".length);

    const png = async (): Promise<Blob> => {
      const canvas = document.createElement("canvas");
      canvas.width = 40;
      canvas.height = 30;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#22b14c";
      ctx.fillRect(0, 0, 40, 30);
      return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/png"));
    };

    const form = new FormData();
    if (name !== undefined) form.append("name", name);
    if (side !== undefined) form.append("side", side);
    if (body === "png") form.append("file", await png(), "template.png");
    // Claims to be a PNG; is not one.
    if (body === "fake-png") form.append("file", new Blob(["<svg onload=alert(1)></svg>"], { type: "image/png" }), "x.png");
    // A real PNG signature, padded past 5 MB.
    if (body === "over-limit") form.append("file", new Blob([await png(), new Uint8Array(5 * 1024 * 1024 + 16)], { type: "image/png" }), "big.png");

    const res = await fetch(url, {
      method,
      credentials: "include",
      headers: xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {},
      body: form,
    });
    const text = await res.text();
    let parsed: { error?: { code?: string } } & Partial<{
      id: string;
      name: string;
      imageUrl: string;
      side: number;
      ordering: number;
    }>;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = {};
    }
    return {
      status: res.status,
      code: parsed.error?.code,
      template: parsed.id
        ? {
            id: parsed.id,
            name: parsed.name ?? "",
            imageUrl: parsed.imageUrl ?? "",
            side: parsed.side ?? 0,
            ordering: parsed.ordering ?? 0,
          }
        : undefined,
    };
  }, request);
}

async function createTemplate(page: Page, name: string, side?: number): Promise<TemplateDto> {
  const created = await multipart(page, {
    method: "POST",
    url: TEMPLATES_API,
    name,
    side: side === undefined ? undefined : String(side),
    body: "png",
  });
  expect(created.status, `create template ${name}`).toBe(200);
  return created.template!;
}

async function deleteTemplate(page: Page, id: string) {
  const status = (await call(page, `${TEMPLATES_API}/${id}`, { method: "DELETE" })).status;
  expect([200, 204, 404]).toContain(status);
}

/** Saves the page as a template through "Lưu làm mẫu" (or "Lưu thành mẫu mới"). */
async function saveAsTemplate(
  page: Page,
  button: "Lưu làm mẫu" | "Lưu thành mẫu mới",
  name: string,
  side?: "Trái" | "Phải",
): Promise<TemplateDto> {
  await drawingDialog(page).getByRole("button", { name: button, exact: true }).click();
  const naming = page.getByRole("dialog", { name: "Lưu làm mẫu lược đồ" });
  await naming.getByRole("textbox").fill(name);
  if (side) await naming.getByRole("radio", { name: side, exact: true }).check();
  const created = page.waitForResponse((res) => res.url().endsWith(TEMPLATES_API) && res.request().method() === "POST");
  await naming.getByRole("button", { name: "Lưu" }).click();
  const response = await created;
  expect(response.status()).toBe(200);
  await expect(naming).toBeHidden();
  await expect(page.getByText("Đã lưu mẫu lược đồ").first()).toBeVisible();
  return (await response.json()) as TemplateDto;
}

test.describe("Lược đồ — ảnh tải lên và mẫu đã lưu (R-1395)", () => {
  test("an uploaded image is a picture to move, size, turn and flip, and is kept with the sheet", async ({ page }) => {
    test.slow();
    await login(page);
    const sheetId = await openNewSheet(page);
    await openDrawing(page);
    const dialog = drawingDialog(page);
    const selection = dialog.getByRole("toolbar", { name: "Đối tượng đang chọn" });

    // 200 × 100 goes on as it is, in the middle: x 401–601, y 278.5–378.5.
    await uploadImage(page, { name: "hai-mau.png", mimeType: "image/png", buffer: await twoColourPng(page, 200, 100) });
    await expect(selection).toBeVisible();
    await expect.poll(() => colourAt(page, 450, 328)).toBe(RED);
    expect(await colourAt(page, 551, 328)).toBe(BLUE);
    expect(await colourAt(page, 380, 328)).toBe("");

    // Lật ngang swaps the halves; Hoàn tác brings them back and lets go of it.
    await selection.getByRole("button", { name: "Lật ngang" }).click();
    expect(await colourAt(page, 450, 328)).toBe(BLUE);
    expect(await colourAt(page, 551, 328)).toBe(RED);
    await dialog.getByRole("button", { name: "Hoàn tác" }).click();
    expect(await colourAt(page, 450, 328)).toBe(RED);
    await expect(selection).toBeHidden();

    // Lật dọc keeps a left/right picture as it is — and is undone the same way.
    await page.mouse.click(...(await screenAt(page, 501, 328)));
    await expect(selection).toBeVisible();
    await selection.getByRole("button", { name: "Lật dọc" }).click();
    expect(await colourAt(page, 450, 328)).toBe(RED);
    await dialog.getByRole("button", { name: "Hoàn tác" }).click();

    // Turned from the knob: dragged round to the right, a quarter turn — red on top.
    await page.mouse.click(...(await screenAt(page, 501, 328)));
    await expect(selection).toBeVisible();
    const [topX, topY] = await screenAt(page, 501, 278.5);
    const [midX, midY] = await screenAt(page, 501, 328.5);
    await dragScreen(page, [topX, topY - KNOB_GAP], [midX + 160, midY]);
    await expect.poll(() => colourAt(page, 501, 270)).toBe(RED);
    expect(await colourAt(page, 501, 390)).toBe(BLUE);
    expect(await colourAt(page, 560, 328)).toBe("");
    await dialog.getByRole("button", { name: "Hoàn tác" }).click();
    expect(await colourAt(page, 450, 328)).toBe(RED);

    // Moved by dragging it: 200 page px to the left — x 201–401.
    await page.mouse.click(...(await screenAt(page, 501, 328)));
    await dragScreen(page, await screenAt(page, 501, 328), await screenAt(page, 301, 328));
    expect(await colourAt(page, 250, 328)).toBe(RED);
    expect(await colourAt(page, 351, 328)).toBe(BLUE);
    expect(await colourAt(page, 450, 328)).toBe("");

    // Sized from the bottom-right handle: it now reaches past where it ended.
    expect(await colourAt(page, 430, 400)).toBe("");
    await dragScreen(page, await screenAt(page, 401, 378.5), await screenAt(page, 521, 458.5));
    expect(await colourAt(page, 430, 400)).toBe(BLUE);
    expect(await colourAt(page, 220, 300)).toBe(RED);

    // Áp dụng, then Lưu: the picture is in the cell, and still there after a reload.
    await dialog.getByRole("button", { name: "Áp dụng" }).click();
    await expect(dialog).toBeHidden();
    await expect(drawingCell(page).locator("img")).toBeVisible();
    const saved = page.waitForResponse(
      (res) => /\/patient-medical-records\/[0-9a-f-]{36}$/.test(res.url()) && res.request().method() === "PUT",
    );
    await page.locator(".pd-medical-bar").getByRole("button", { name: "Lưu" }).click();
    expect((await saved).ok()).toBeTruthy();

    await page.reload();
    await page.locator(".pd-medical-form", { hasText: FORM }).locator(".pd-sheet-card").last().locator(".pd-sheet-open").click();
    const loaded = await drawingCell(page)
      .locator("img")
      .evaluate(async (img: HTMLImageElement) => {
        await img.decode().catch(() => undefined);
        return img.complete && img.naturalWidth > 0;
      });
    expect(loaded).toBe(true);

    expect(await cancelSheet(page, sheetId)).toBe(200);
  });

  test("a file that is not an image is refused on the pad, and the page stays as it was", async ({ page }) => {
    await login(page);
    const sheetId = await openNewSheet(page);
    await openDrawing(page);

    await uploadImage(page, { name: "khong-phai-anh.png", mimeType: "image/png", buffer: Buffer.from("not an image at all") });
    await expect(page.getByText("Không đọc được ảnh này.").first()).toBeVisible();
    await expect(drawingDialog(page).getByRole("toolbar", { name: "Đối tượng đang chọn" })).toBeHidden();
    expect(await colourAt(page, 501, 328)).toBe("");
    await expect(drawingDialog(page).getByRole("button", { name: "Lưu làm mẫu" })).toBeDisabled();

    expect(await cancelSheet(page, sheetId)).toBe(200);
  });

  test("admin saves a template, is told when the page has changed, updates, renames and deletes it", async ({ page }) => {
    test.slow();
    const name = `E2E mẫu ${runId()}`;
    const renamed = `${name} (đổi)`;
    await login(page);
    const sheetId = await openNewSheet(page);
    await openDrawing(page);
    const dialog = drawingDialog(page);
    const card = editingCard(page);
    const status = card.getByRole("status");
    const update = card.getByRole("button", { name: "Cập nhật mẫu" });
    let templateId = "";

    try {
      // Nothing to save on a bare page; no template is being edited.
      await expect(dialog.getByRole("button", { name: "Lưu làm mẫu" })).toBeDisabled();
      await expect(card).toBeHidden();

      await drag(page, [0.2, 0.3], [0.5, 0.3]);
      const saved = await saveAsTemplate(page, "Lưu làm mẫu", name);
      templateId = saved.id;

      // Saved: the page is now tied to it, with nothing new to put back.
      await expect(card).toBeVisible();
      await expect(card).toContainText(name);
      await expect(status).toHaveText("Chưa có thay đổi");
      await expect(update).toBeDisabled();
      await expect(templateButton(page, name)).toHaveAttribute("aria-current", "true");
      await expect(dialog.getByRole("button", { name: "Lưu thành mẫu mới" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Lưu làm mẫu", exact: true })).toHaveCount(0);

      // Drawn on again: told so, in the card and with a dot on the list.
      await drag(page, [0.2, 0.6], [0.5, 0.6]);
      await expect(status).toHaveText("Có thay đổi chưa lưu");
      await expect(update).toBeEnabled();
      await expect(templateButton(page, name).locator(".sketch-template-dot")).toBeVisible();

      // Cập nhật mẫu: same template, new picture, served under a new address.
      const thumb = templateButton(page, name).locator("img");
      const oldSrc = (await thumb.getAttribute("src")) ?? "";
      const before = await bytesOf(page, oldSrc);
      const replaced = page.waitForResponse(
        (res) => res.url().endsWith(`${TEMPLATES_API}/${templateId}/image`) && res.request().method() === "PUT",
      );
      await update.click();
      expect((await replaced).status()).toBe(200);
      await expect(page.getByText(`Đã cập nhật mẫu "${name}"`).first()).toBeVisible();
      await expect(status).toHaveText("Chưa có thay đổi");
      await expect(update).toBeDisabled();
      await expect(thumb).not.toHaveAttribute("src", oldSrc);
      const after = await bytesOf(page, (await thumb.getAttribute("src")) ?? "");
      expect(after.status).toBe(200);
      expect(after.hash).not.toBe(before.hash);
      const listed = await call<{ items: TemplateDto[] }>(page, TEMPLATES_API);
      expect(listed.body.items.filter((item) => item.name === name)).toHaveLength(1);

      // Undo takes the page back from what was put in: changed again. Redo: not.
      await dialog.getByRole("button", { name: "Hoàn tác" }).click();
      await expect(status).toHaveText("Có thay đổi chưa lưu");
      await dialog.getByRole("button", { name: "Làm lại" }).click();
      await expect(status).toHaveText("Chưa có thay đổi");

      // × lets go of the template without clearing the page.
      await card.getByRole("button", { name: "Thôi sửa mẫu này" }).click();
      await expect(card).toBeHidden();
      await expect(dialog.getByRole("button", { name: "Lưu làm mẫu", exact: true })).toBeEnabled();
      await expect(templateButton(page, name)).not.toHaveAttribute("aria-current", "true");
      expect(await colourAt(page, 350, 0.6 * PAGE_HEIGHT)).not.toBe("");

      // Picked on a page drawn on: asked first, then tied to it again.
      await templateButton(page, name).click();
      const ask = page.getByRole("dialog", { name: "Thay bản vẽ hiện tại?" });
      await expect(ask).toBeVisible();
      await ask.getByRole("button", { name: "Thay thế" }).click();
      await expect(ask).toBeHidden();
      await expect(card).toBeVisible();
      await expect(status).toHaveText("Chưa có thay đổi");

      // Changed, then picked again: the ask says the changes would be lost; Huỷ keeps them.
      await drag(page, [0.7, 0.2], [0.9, 0.2]);
      await expect(status).toHaveText("Có thay đổi chưa lưu");
      await templateButton(page, name).click();
      await expect(ask).toContainText(`kể cả các thay đổi chưa lưu vào mẫu "${name}"`);
      await ask.getByRole("button", { name: "Huỷ" }).click();
      await expect(ask).toBeHidden();
      await expect(status).toHaveText("Có thay đổi chưa lưu");
      expect(await colourAt(page, 0.8 * PAGE_WIDTH, 0.2 * PAGE_HEIGHT)).not.toBe("");

      // Renamed: the card follows, still tied and still changed.
      await dialog.getByRole("button", { name: `Đổi tên / chuyển tab ${name}`, exact: true }).click();
      const naming = page.getByRole("dialog", { name: "Sửa mẫu lược đồ" });
      await expect(naming.getByRole("textbox")).toHaveValue(name);
      await expect(naming.getByRole("button", { name: "Lưu" })).toBeDisabled();
      await naming.getByRole("textbox").fill(renamed);
      await naming.getByRole("button", { name: "Lưu" }).click();
      await expect(page.getByText("Đã cập nhật mẫu lược đồ").first()).toBeVisible();
      await expect(card).toContainText(renamed);
      await expect(status).toHaveText("Có thay đổi chưa lưu");

      // Saved as a new template while one is edited: the page moves to the new one.
      const second = await saveAsTemplate(page, "Lưu thành mẫu mới", `${name} b`);
      await expect(card).toContainText(`${name} b`);
      await expect(status).toHaveText("Chưa có thay đổi");
      await expect(templateButton(page, `${name} b`)).toHaveAttribute("aria-current", "true");
      await deleteTemplate(page, second.id);

      // Kept after a reload — and a new dialog starts tied to nothing.
      await page.reload();
      await page.locator(".pd-medical-form", { hasText: FORM }).locator(".pd-sheet-card").last().locator(".pd-sheet-open").click();
      await openDrawing(page);
      await expect(templateButton(page, renamed)).toBeVisible();
      await expect(templateButton(page, `${name} b`)).toHaveCount(0);
      await expect(card).toBeHidden();

      // Picked on a bare page: no ask, tied straight away. Deleted while tied: the card goes.
      await templateButton(page, renamed).click();
      await expect(page.getByRole("dialog", { name: "Thay bản vẽ hiện tại?" })).toBeHidden();
      await expect(card).toBeVisible();
      const imageUrl = (await templateButton(page, renamed).locator("img").getAttribute("src")) ?? "";
      await dialog.getByRole("button", { name: `Xoá mẫu ${renamed}`, exact: true }).click();
      const confirm = page.getByRole("dialog").filter({ hasText: `Xoá mẫu "${renamed}"?` });
      await confirm.getByRole("button", { name: /Xoá$/ }).click();
      await expect(page.getByText("Đã xoá mẫu lược đồ").first()).toBeVisible();
      await expect(templateButton(page, renamed)).toHaveCount(0);
      await expect(card).toBeHidden();
      // The page keeps what was drawn from it.
      expect(await colourAt(page, 350, 0.3 * PAGE_HEIGHT)).not.toBe("");
      expect((await bytesOf(page, imageUrl)).status).toBe(404);
      templateId = "";
    } finally {
      if (templateId) await deleteTemplate(page, templateId);
      expect(await cancelSheet(page, sheetId)).toBe(200);
    }
  });

  test("the templates API refuses bad names, duplicates, non-PNGs and oversized files", async ({ page }) => {
    const name = `E2E API ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name);

    try {
      const refused = async (request: Parameters<typeof multipart>[1]) => multipart(page, request);

      // Names: taken (also with other case and spaces round it), blank, too long.
      expect((await refused({ method: "POST", url: TEMPLATES_API, name, body: "png" })).code).toBe("BlueDental:Patient:0044");
      expect((await refused({ method: "POST", url: TEMPLATES_API, name: `  ${name.toUpperCase()}  `, body: "png" })).code).toBe(
        "BlueDental:Patient:0044",
      );
      for (const bad of ["", "   ", "x".repeat(129)]) {
        const result = await refused({ method: "POST", url: TEMPLATES_API, name: bad, body: "png" });
        expect(result.status, `name "${bad.slice(0, 5)}…" (${bad.length})`).toBeGreaterThanOrEqual(400);
        expect(result.code).toBe("BlueDental:Patient:0043");
      }
      // 128 characters is still fine.
      const longest = await createTemplate(page, `${name} ${"y".repeat(128 - name.length - 1)}`);
      await deleteTemplate(page, longest.id);

      // Pictures: not a PNG, none at all, over 5 MB.
      expect((await refused({ method: "POST", url: TEMPLATES_API, name: `${name} 2`, body: "fake-png" })).code).toBe(
        "BlueDental:Patient:0024",
      );
      expect((await refused({ method: "POST", url: TEMPLATES_API, name: `${name} 2`, body: "none" })).status).toBeGreaterThanOrEqual(400);
      expect((await refused({ method: "POST", url: TEMPLATES_API, name: `${name} 2`, body: "over-limit" })).status).toBeGreaterThanOrEqual(
        400,
      );
      const after = await call<{ items: TemplateDto[] }>(page, TEMPLATES_API);
      expect(after.body.items.some((item) => item.name === `${name} 2`)).toBe(false);

      // Cập nhật mẫu: only a PNG, only an existing template; a good one gets a new address.
      const fake = await refused({ method: "PUT", url: `${TEMPLATES_API}/${template.id}/image`, body: "fake-png" });
      expect(fake.code).toBe("BlueDental:Patient:0024");
      expect((await refused({ method: "PUT", url: `${TEMPLATES_API}/${template.id}/image`, body: "over-limit" })).status).toBeGreaterThanOrEqual(
        400,
      );
      expect((await refused({ method: "PUT", url: `${TEMPLATES_API}/${crypto.randomUUID()}/image`, body: "png" })).status).toBe(404);
      const replaced = await refused({ method: "PUT", url: `${TEMPLATES_API}/${template.id}/image`, body: "png" });
      expect(replaced.status).toBe(200);
      expect(replaced.template?.imageUrl).not.toBe(template.imageUrl);
      expect(replaced.template?.name).toBe(name);

      // Rename: to a taken name, to nothing, of a template that is gone.
      const other = await createTemplate(page, `${name} khác`);
      const clash = await call(page, `${TEMPLATES_API}/${other.id}`, { method: "PUT", json: { name: name.toLowerCase() } });
      expect(clash.body.error?.code).toBe("BlueDental:Patient:0044");
      const blank = await call(page, `${TEMPLATES_API}/${other.id}`, { method: "PUT", json: { name: " " } });
      expect(blank.body.error?.code).toBe("BlueDental:Patient:0043");
      // Its own name again, in other case, is not a clash.
      const same = await call<TemplateDto>(page, `${TEMPLATES_API}/${other.id}`, { method: "PUT", json: { name: `${name} KHÁC` } });
      expect(same.status).toBe(200);
      await deleteTemplate(page, other.id);
      expect((await call(page, `${TEMPLATES_API}/${other.id}`, { method: "PUT", json: { name: "x" } })).status).toBe(404);
      expect((await call(page, `${TEMPLATES_API}/${other.id}`, { method: "DELETE" })).status).toBe(404);
      expect((await call(page, `${TEMPLATES_API}/${other.id}/image`)).status).toBe(404);
    } finally {
      await deleteTemplate(page, template.id);
    }
  });

  test("whoever does not manage templates only picks one: the server refuses the rest, and the pad offers no more", async ({ browser, page }) => {
    test.slow();
    const name = `E2E bác sĩ ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name);
    const run = runId();
    const writer = await createRunStaff(page, await firstBranchId(page), run, { roleNames: [SHEET_WRITER_ROLE] });

    const doctorContext = await browser.newContext();
    const doctor = await doctorContext.newPage();
    let sheetId = "";
    try {
      await login(doctor, { userName: `tk-e2e-${run}`, password: RUN_STAFF_PASSWORD });
      await doctor.goto("/patient");

      // Read: yes. Save, rename, update, delete: no.
      const listed = await call<{ items: TemplateDto[] }>(doctor, TEMPLATES_API);
      expect(listed.status).toBe(200);
      expect(listed.body.items.some((item) => item.id === template.id)).toBe(true);
      expect((await bytesOf(doctor, template.imageUrl)).status).toBe(200);
      expect((await multipart(doctor, { method: "POST", url: TEMPLATES_API, name: `${name} 2`, body: "png" })).status).toBe(403);
      expect((await multipart(doctor, { method: "PUT", url: `${TEMPLATES_API}/${template.id}/image`, body: "png" })).status).toBe(403);
      expect((await call(doctor, `${TEMPLATES_API}/${template.id}`, { method: "PUT", json: { name: `${name} 3` } })).status).toBe(403);
      expect((await call(doctor, `${TEMPLATES_API}/${template.id}`, { method: "DELETE" })).status).toBe(403);
      // R-1398: nor put it in another place or tab.
      expect(
        (
          await call(doctor, `${TEMPLATES_API}/reorder`, {
            method: "PUT",
            json: { id: template.id, ordering: 5 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await call(doctor, `${TEMPLATES_API}/${template.id}`, {
            method: "PUT",
            json: { name, side: RIGHT },
          })
        ).status,
      ).toBe(403);
      const still = await call<{ items: TemplateDto[] }>(page, TEMPLATES_API);
      const kept = still.body.items.find((item) => item.id === template.id);
      expect(kept?.name).toBe(name);
      expect(kept?.side).toBe(LEFT);

      // On the pad: upload and pick, nothing else; the template picked is marked.
      sheetId = await openNewSheet(doctor);
      await openDrawing(doctor);
      const dialog = drawingDialog(doctor);
      await expect(dialog.getByRole("button", { name: "Tải ảnh lên" })).toBeEnabled();
      await expect(dialog.getByRole("button", { name: /^Lưu (làm|thành) mẫu/ })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: `Đổi tên / chuyển tab ${name}` })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: `Kéo thả để sắp xếp ${name}` })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: `Xoá mẫu ${name}` })).toHaveCount(0);
      await templateButton(doctor, name).click();
      await expect(templateButton(doctor, name)).toHaveAttribute("aria-current", "true");
      await expect(editingCard(doctor)).toHaveCount(0);
      await expect.poll(() => colourAt(doctor, 501, 328)).not.toBe("");
      await drag(doctor, [0.1, 0.1], [0.3, 0.1]);
      await expect(templateButton(doctor, name).locator(".sketch-template-dot")).toHaveCount(0);
    } finally {
      if (sheetId) await cancelSheet(doctor, sheetId);
      await doctorContext.close();
      await deleteStaff(page, writer.id);
      await deleteTemplate(page, template.id);
    }
  });

  test("the list is one for the whole system: another branch sees the same templates", async ({ browser, page }) => {
    const name = `E2E chi nhánh ${runId()}`;
    await login(page);
    await page.goto("/patient");
    const template = await createTemplate(page, name);

    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    try {
      await login(other, BRANCH2_USER);
      await other.goto("/patient");
      const listed = await call<{ items: TemplateDto[] }>(other, TEMPLATES_API);
      expect(listed.status).toBe(200);
      expect(listed.body.items.some((item) => item.id === template.id)).toBe(true);
      expect((await bytesOf(other, template.imageUrl)).status).toBe(200);
    } finally {
      await otherContext.close();
      await deleteTemplate(page, template.id);
    }
  });

  test("a signed-out request cannot list or read the templates", async ({ playwright, baseURL }) => {
    const anonymous = await playwright.request.newContext({ baseURL });
    expect((await anonymous.get(TEMPLATES_API)).status()).toBe(401);
    expect((await anonymous.get(`${TEMPLATES_API}/${crypto.randomUUID()}/image`)).status()).toBe(401);
    await anonymous.dispose();
  });
});

/* ── R-1398: Trái / Phải tabs and the order inside each ─────────────────────── */

function tabButton(page: Page, label: "Trái" | "Phải") {
  return drawingDialog(page).getByRole("group", { name: "Tab mẫu lược đồ" }).getByRole("button", { name: label, exact: true });
}

function gripOf(page: Page, name: string) {
  return drawingDialog(page).getByRole("button", {
    name: `Kéo thả để sắp xếp ${name}`,
    exact: true,
  });
}

/** The names shown in the open tab, top first, of the templates this test made. */
async function shownOf(page: Page, mine: string[]): Promise<string[]> {
  const labels = await drawingDialog(page)
    .locator(".sketch-templates-list")
    .getByRole("button", { name: /^Dùng mẫu / })
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") ?? ""));
  return labels.map((label) => label.replace(/^Dùng mẫu /, "")).filter((name) => mine.includes(name));
}

async function listOf(page: Page): Promise<TemplateDto[]> {
  const listed = await call<{ items: TemplateDto[] }>(page, TEMPLATES_API);
  expect(listed.status).toBe(200);
  return listed.body.items;
}

async function tabOf(page: Page, side: number): Promise<TemplateDto[]> {
  return (await listOf(page)).filter((item) => item.side === side);
}

async function reorder(page: Page, id: string, ordering: number) {
  return call(page, `${TEMPLATES_API}/reorder`, { method: "PUT", json: { id, ordering } });
}

/** A tab as the server holds it: id → place. */
function placesOf(tab: TemplateDto[]): Record<string, number> {
  return Object.fromEntries(tab.map((item) => [item.id, item.ordering]));
}

/** Waits for the one reorder call a drop makes, and returns its status and body. */
function nextReorder(page: Page) {
  return page.waitForResponse((res) => res.url().endsWith(`${TEMPLATES_API}/reorder`) && res.request().method() === "PUT");
}

/** Drags a template by its grip until its middle sits on another one's middle. */
async function dragTemplate(page: Page, moving: TemplateDto, onto: TemplateDto) {
  const item = drawingDialog(page).locator(`[data-template-id="${moving.id}"]`);
  const target = drawingDialog(page).locator(`[data-template-id="${onto.id}"]`);
  await item.hover();
  const grip = await gripOf(page, moving.name).boundingBox();
  const from = await item.boundingBox();
  const to = await target.boundingBox();
  if (!grip || !from || !to) throw new Error("template not on screen");
  const start: [number, number] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  await page.mouse.move(...start);
  await page.mouse.down();
  for (let step = 1; step <= 15; step += 1) {
    await page.mouse.move(start[0], start[1] + (dy * step) / 15);
  }
  await page.mouse.up();
}

test.describe("Lược đồ — tab Trái / Phải và kéo thả sắp xếp mẫu (R-1398)", () => {
  test("Trái opens first; a template is saved into the tab picked, on top; the pencil moves one to the other tab", async ({ page }) => {
    test.slow();
    const run = runId();
    const [a, b, r, c, d] = ["trái A", "trái B", "phải R", "phải C", "phải D"].map((label) => `E2E ${label} ${run}`);
    const d2 = `${d} 2`;
    const mine = [a, b, r, c, d, d2];
    const ids: string[] = [];
    await login(page);
    const sheetId = await openNewSheet(page);

    try {
      // No tab given: Trái, on top. Each new one pushes the rest down.
      const ta = await createTemplate(page, a);
      ids.push(ta.id);
      expect(ta.side).toBe(LEFT);
      expect(ta.ordering).toBe(1);
      ids.push((await createTemplate(page, b, LEFT)).id);
      const tr = await createTemplate(page, r, RIGHT);
      ids.push(tr.id);
      expect(tr.side).toBe(RIGHT);
      expect(tr.ordering).toBe(1);

      await openDrawing(page);
      const dialog = drawingDialog(page);
      await expect(tabButton(page, "Trái")).toHaveAttribute("aria-pressed", "true");
      await expect(tabButton(page, "Phải")).toHaveAttribute("aria-pressed", "false");
      await expect.poll(() => shownOf(page, mine)).toEqual([b, a]);
      await expect(templateButton(page, r)).toHaveCount(0);

      await tabButton(page, "Phải").click();
      await expect(tabButton(page, "Phải")).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => shownOf(page, mine)).toEqual([r]);
      await expect(templateButton(page, a)).toHaveCount(0);

      // Saved from Phải: the naming dialog starts on Phải, and the template goes on top there.
      await drag(page, [0.2, 0.3], [0.5, 0.3]);
      await dialog.getByRole("button", { name: "Lưu làm mẫu", exact: true }).click();
      const naming = page.getByRole("dialog", { name: "Lưu làm mẫu lược đồ" });
      await expect(naming.getByRole("radio", { name: "Phải", exact: true })).toBeChecked();
      await expect(naming.getByRole("radio", { name: "Trái", exact: true })).not.toBeChecked();
      await naming.getByRole("button", { name: "Huỷ", exact: true }).click();
      await expect(naming).toBeHidden();
      const tc = await saveAsTemplate(page, "Lưu làm mẫu", c);
      ids.push(tc.id);
      expect(tc.side).toBe(RIGHT);
      expect(tc.ordering).toBe(1);
      await expect.poll(() => shownOf(page, mine)).toEqual([c, r]);

      // Saved from Trái into Phải: the list follows it to Phải.
      await tabButton(page, "Trái").click();
      const td = await saveAsTemplate(page, "Lưu thành mẫu mới", d, "Phải");
      ids.push(td.id);
      expect(td.side).toBe(RIGHT);
      await expect(tabButton(page, "Phải")).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => shownOf(page, mine)).toEqual([d, c, r]);
      await expect(templateButton(page, d)).toHaveAttribute("aria-current", "true");

      // The pencil opens on the template's own tab; nothing changed, nothing to save.
      await tabButton(page, "Trái").click();
      await dialog.getByRole("button", { name: `Đổi tên / chuyển tab ${a}`, exact: true }).click();
      const edit = page.getByRole("dialog", { name: "Sửa mẫu lược đồ" });
      const save = edit.getByRole("button", { name: "Lưu" });
      await expect(edit.getByRole("textbox")).toHaveValue(a);
      await expect(edit.getByRole("radio", { name: "Trái", exact: true })).toBeChecked();
      await expect(save).toBeDisabled();
      // There and back again is no change either.
      await edit.getByRole("radio", { name: "Phải", exact: true }).check();
      await expect(save).toBeEnabled();
      await edit.getByRole("radio", { name: "Trái", exact: true }).check();
      await expect(save).toBeDisabled();

      // Moved to Phải: gone from Trái (which stays open), on top of Phải.
      await edit.getByRole("radio", { name: "Phải", exact: true }).check();
      const moved = page.waitForResponse((res) => res.url().endsWith(`${TEMPLATES_API}/${ta.id}`) && res.request().method() === "PUT");
      await save.click();
      expect((await moved).status()).toBe(200);
      await expect(page.getByText(`Đã chuyển mẫu "${a}" sang tab Phải`).first()).toBeVisible();
      await expect(edit).toBeHidden();
      await expect(tabButton(page, "Trái")).toHaveAttribute("aria-pressed", "true");
      await expect(templateButton(page, a)).toHaveCount(0);
      await expect.poll(() => shownOf(page, mine)).toEqual([b]);
      await tabButton(page, "Phải").click();
      await expect.poll(() => shownOf(page, mine)).toEqual([a, d, c, r]);

      // Renamed only: it keeps its tab and place.
      await dialog.getByRole("button", { name: `Đổi tên / chuyển tab ${d}`, exact: true }).click();
      await expect(edit.getByRole("radio", { name: "Phải", exact: true })).toBeChecked();
      await edit.getByRole("textbox").fill(d2);
      await edit.getByRole("button", { name: "Lưu" }).click();
      await expect(page.getByText("Đã cập nhật mẫu lược đồ").first()).toBeVisible();
      await expect.poll(() => shownOf(page, mine)).toEqual([a, d2, c, r]);
      // The page stays tied to it under its new name.
      await expect(editingCard(page)).toContainText(d2);

      // As the server holds it, one after another from the top of Phải.
      const right = (await tabOf(page, RIGHT)).filter((item) => ids.includes(item.id));
      expect(right.map((item) => item.name)).toEqual([a, d2, c, r]);
      expect(right.map((item) => item.ordering)).toEqual([1, 2, 3, 4]);
      expect((await tabOf(page, LEFT)).some((item) => item.id === ta.id)).toBe(false);

      // A new dialog opens on Trái again, whatever was open last.
      await page.reload();
      await page.locator(".pd-medical-form", { hasText: FORM }).locator(".pd-sheet-card").last().locator(".pd-sheet-open").click();
      await openDrawing(page);
      await expect(tabButton(page, "Trái")).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => shownOf(page, mine)).toEqual([b]);
    } finally {
      for (const id of ids) await deleteTemplate(page, id);
      expect(await cancelSheet(page, sheetId)).toBe(200);
    }
  });

  test.describe("on a screen tall enough to show a few templates", () => {
    // At 1280×720 the list shows about one template, and a drag reaching its edge
    // scrolls it (dnd-kit auto-scroll) — right on screen, but no place to aim at.
    test.use({ viewport: { width: 1920, height: 1080 } });

    test("admin drags a template into place by mouse or keyboard: kept after a reload, the other tab untouched", async ({ page }) => {
      test.slow();
      const run = runId();
      await login(page);
      const sheetId = await openNewSheet(page);
      const made: TemplateDto[] = [];

      try {
        for (const label of ["X", "Y", "Z"]) made.push(await createTemplate(page, `E2E kéo ${label} ${run}`, LEFT));
        made.push(await createTemplate(page, `E2E kéo phải ${run}`, RIGHT));
        const [x, y, z] = made;
        const mine = made.map((item) => item.name);
        const rightBefore = placesOf(await tabOf(page, RIGHT));

        await openDrawing(page);
        await expect.poll(() => shownOf(page, mine)).toEqual([z.name, y.name, x.name]);
        // The grip is the admin's, one per template.
        await expect(gripOf(page, x.name)).toHaveCount(1);

        // Mouse: Z dropped on Y, the second place — Y moves up.
        const dropped = nextReorder(page);
        await dragTemplate(page, z, y);
        const response = await dropped;
        expect(response.status()).toBe(204);
        expect(response.request().postDataJSON()).toEqual({ id: z.id, ordering: 2 });
        await expect.poll(() => shownOf(page, mine)).toEqual([y.name, z.name, x.name]);

        // Keyboard: X picked up with Space, two up, put down with Space — the top.
        await gripOf(page, x.name).focus();
        const keyed = nextReorder(page);
        await page.keyboard.press("Space");
        await expect(drawingDialog(page).locator(".sketch-template--dragging")).toHaveCount(1);
        // The drag measures its targets first; ↑ before that has nowhere to go. Each
        // template it passes slides down to make room.
        for (const passed of [z, y]) {
          await expect(async () => {
            await page.keyboard.press("ArrowUp");
            await expect(drawingDialog(page).locator(`[data-template-id="${passed.id}"]`)).toHaveAttribute(
              "style",
              /--sketch-drag-transform: translate3d\(0px, [1-9]/,
              { timeout: 500 },
            );
          }).toPass({ timeout: 5000 });
        }
        await page.keyboard.press("Space");
        await expect(drawingDialog(page).locator(".sketch-template--dragging")).toHaveCount(0);
        const keyedResponse = await keyed;
        expect(keyedResponse.status()).toBe(204);
        expect(keyedResponse.request().postDataJSON()).toEqual({ id: x.id, ordering: 1 });
        await expect.poll(() => shownOf(page, mine)).toEqual([x.name, y.name, z.name]);

        // A drop back where it was sends nothing.
        let sent = false;
        const listen = (req: { url: () => string }) => {
          if (req.url().endsWith(`${TEMPLATES_API}/reorder`)) sent = true;
        };
        page.on("request", listen);
        await wiggleTemplate(page, x.name);
        await page.waitForTimeout(500);
        page.off("request", listen);
        expect(sent).toBe(false);

        // Kept: after a reload, and as the server holds it.
        await page.reload();
        await page.locator(".pd-medical-form", { hasText: FORM }).locator(".pd-sheet-card").last().locator(".pd-sheet-open").click();
        await openDrawing(page);
        await expect.poll(() => shownOf(page, mine)).toEqual([x.name, y.name, z.name]);
        const left = (await tabOf(page, LEFT)).filter((item) => mine.includes(item.name));
        expect(left.map((item) => item.ordering)).toEqual([1, 2, 3]);
        // Phải was never renumbered.
        expect(placesOf(await tabOf(page, RIGHT))).toEqual(rightBefore);
      } finally {
        for (const item of made) await deleteTemplate(page, item.id);
        expect(await cancelSheet(page, sheetId)).toBe(200);
      }
    });
  });

  test("the order API: a template is put anywhere in its tab, the ends are held, a bad tab is refused", async ({ page }) => {
    const run = runId();
    await login(page);
    await page.goto("/patient");
    const made: TemplateDto[] = [];

    try {
      // Every template is in one of the two tabs, listed tab by tab, top first, no two in one place.
      const all = await listOf(page);
      expect(all.every((item) => item.side === LEFT || item.side === RIGHT)).toBe(true);
      expect(all.map((item) => item.side)).toEqual([...all.map((item) => item.side)].sort());
      for (const side of [LEFT, RIGHT]) {
        const places = all.filter((item) => item.side === side).map((item) => item.ordering);
        expect(places.every((place, i) => i === 0 || place > places[i - 1])).toBe(true);
      }

      for (const label of ["P", "Q", "R"]) made.push(await createTemplate(page, `E2E thứ tự ${label} ${run}`));
      const [p, q, r] = made;
      const s = await createTemplate(page, `E2E thứ tự S ${run}`, RIGHT);
      made.push(s);
      const ids = made.map((item) => item.id);
      const leftOf = async () => (await tabOf(page, LEFT)).filter((item) => ids.includes(item.id));
      const rightBefore = placesOf(await tabOf(page, RIGHT));
      expect((await leftOf()).map((item) => [item.id, item.ordering])).toEqual([
        [r.id, 1],
        [q.id, 2],
        [p.id, 3],
      ]);

      // P to the top.
      expect((await reorder(page, p.id, 1)).status).toBe(204);
      expect((await leftOf()).map((item) => item.id)).toEqual([p.id, r.id, q.id]);
      // R far past the end: last of Trái. R to 0: the top.
      expect((await reorder(page, r.id, 999)).status).toBe(204);
      const leftTab = await tabOf(page, LEFT);
      expect(leftTab.at(-1)?.id).toBe(r.id);
      expect(leftTab.at(-1)?.ordering).toBe(leftTab.length);
      expect((await reorder(page, r.id, 0)).status).toBe(204);
      expect((await leftOf()).map((item) => [item.id, item.ordering])).toEqual([
        [r.id, 1],
        [p.id, 2],
        [q.id, 3],
      ]);
      // Phải untouched by all of it; a template that is not there is not found.
      expect(placesOf(await tabOf(page, RIGHT))).toEqual(rightBefore);
      expect((await reorder(page, crypto.randomUUID(), 1)).status).toBe(404);

      // A tab other than Trái or Phải: refused on save (by the form binding) and on edit
      // (by the template itself), nothing stored.
      for (const side of ["0", "3", "giữa"]) {
        const refused = await multipart(page, {
          method: "POST",
          url: TEMPLATES_API,
          name: `E2E tab ${side} ${run}`,
          side,
          body: "png",
        });
        expect(refused.status, `side ${side}`).toBe(400);
      }
      expect((await listOf(page)).some((item) => item.name.startsWith(`E2E tab `) && item.name.endsWith(run))).toBe(false);
      for (const side of [0, 7]) {
        const badMove = await call(page, `${TEMPLATES_API}/${q.id}`, {
          method: "PUT",
          json: { name: q.name, side },
        });
        expect(badMove.status, `side ${side}`).toBe(403);
        expect(badMove.body.error?.code).toBe("BlueDental:Patient:0049");
      }
      expect((await tabOf(page, LEFT)).some((item) => item.id === q.id)).toBe(true);

      // Moved by the edit: on top of Phải, the rest of Phải one place down; Trái closes up.
      const movedQ = await call<TemplateDto>(page, `${TEMPLATES_API}/${q.id}`, {
        method: "PUT",
        json: { name: q.name, side: RIGHT },
      });
      expect(movedQ.status).toBe(200);
      expect([movedQ.body.side, movedQ.body.ordering]).toEqual([RIGHT, 1]);
      const right = await tabOf(page, RIGHT);
      expect(right[0].id).toBe(q.id);
      expect(right.find((item) => item.id === s.id)?.ordering).toBe(rightBefore[s.id] + 1);
      // An edit with no tab keeps the tab.
      const renamedQ = await call<TemplateDto>(page, `${TEMPLATES_API}/${q.id}`, {
        method: "PUT",
        json: { name: `${q.name} 2` },
      });
      expect([renamedQ.body.side, renamedQ.body.ordering]).toEqual([RIGHT, 1]);

      // Deleted from the middle of Trái: the rest keep their order; the next drop closes the gap.
      await reorder(page, p.id, 2);
      await deleteTemplate(page, p.id);
      const afterDelete = await tabOf(page, LEFT);
      expect(afterDelete.findIndex((item) => item.id === r.id)).toBe(0);
      expect((await reorder(page, r.id, 1)).status).toBe(204);
      expect((await tabOf(page, LEFT)).map((item) => item.ordering)).toEqual(afterDelete.map((_, i) => i + 1));
    } finally {
      for (const item of made) await deleteTemplate(page, item.id);
    }
  });
});
