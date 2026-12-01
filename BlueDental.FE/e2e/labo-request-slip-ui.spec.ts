import { expect, test, type Locator } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { BRANCH_ONE, call, LaboStatus, type Paged } from "./fixtures/laboApi";
import {
  CaseType,
  fullSlip,
  laboServices,
  Layout,
  newMaterial,
  newPatient,
  nextSlipNo,
  readBack,
  save,
  slipCatalog,
  shownSlipNo,
  slipNo,
} from "./fixtures/laboSlipApi";
import {
  chooseOption,
  day,
  expectSlipNo,
  fillRequired,
  openLaboTab,
  ordersOf,
  patientRow,
  pickRestoration,
  pickSupplier,
  pickTeeth,
  restorationRows,
  sentOrder,
  slipDialog,
  stamp,
  startSlip,
  typeDate,
} from "./fixtures/laboSlipUi";

/**
 * Feature F-91 through the screens: the Phiếu yêu cầu that replaced tab Đặt
 * hàng, driven from the patient's Labo tab in a real browser — real login,
 * real API, real database, no interception. Every order the browser makes is
 * read back with its own GET.
 */

/** Pages in a PDF, and its first page's size in points (A4 = 595 × 842). */
function pdfShape(pdf: Buffer) {
  const text = pdf.toString("latin1");
  const box = text.match(/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  return {
    pages: (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length,
    size: box ? [Math.round(Number(box[1])), Math.round(Number(box[2]))] : [],
  };
}

test.describe("Labo Phiếu yêu cầu UI (F-91)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("Tạo phiếu Labo from the patient's tab sends a full slip, lands on the patient's Labo list and prints the new sheet", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "ui");
    const no = await nextSlipNo(page, patientId);
    const shown = shownSlipNo(no);
    const dialog = await startSlip(page, patientId);

    await test.step("what is known is already filled", async () => {
      // Today and the hour it was opened (BA 2026-11-16).
      await expect(dialog.getByLabel("Ngày gửi")).toHaveValue(new RegExp(`^${day(0)} \\d{2}:\\d{2}$`));
      await expect(dialog.getByRole("radio", { name: "Ca mới" })).toBeChecked();
      // Mã số is the server's (R-1288): the number the save will take, locked, patient code cut off.
      await expectSlipNo(dialog, shown);
      expect(shown).toMatch(/^\d{8}-001$/);
      await expect(dialog.getByRole("textbox", { name: "Bệnh nhân" })).toContainText("Phiếu YC ui");
      await expect(dialog.getByRole("button", { name: "Tạo phiếu Labo" })).toBeDisabled();
      // P1311: no supplier yet, so its address waits for one.
      await expect(dialog.getByRole("textbox", { name: "Địa chỉ nhà cung cấp" })).toHaveText("Chọn nhà cung cấp trước");
      await expect(dialog.getByRole("status")).toContainText("Chưa chọn nhà cung cấp");
    });

    await test.step("the sheet scrolls with the wheel under a pinned footer", async () => {
      // Playwright scrolls targets into view on its own, so only a real wheel
      // shows whether a person can reach the bottom of the sheet.
      const scroller = dialog.locator(".rs-slip-scroll");
      // A flex column squeezes clipped sections to a hairline: every one must keep its height.
      for (const part of [".rs-info", ".rs-note"]) {
        const box = await dialog.locator(part).first().boundingBox();
        expect(box?.height ?? 0, part).toBeGreaterThan(100);
      }
      await scroller.hover();
      await page.mouse.wheel(0, await scroller.evaluate((el) => el.scrollHeight));
      await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await expect(dialog.getByRole("button", { name: "Tạo phiếu Labo" })).toBeInViewport();
      await expect(dialog.getByLabel("Yêu cầu", { exact: true })).toBeInViewport();
    });

    await test.step("Chỉ định picks teeth in the system's Chọn răng dialog, Răng sữa too", async () => {
      const row = dialog.locator(".rs-teeth");
      await pickTeeth(page, dialog, [55], true);
      await expect(row).toContainText("R55");
      await expect(row).toContainText("Số lượng: 1");
      await pickTeeth(page, dialog, [55], true);
      await expect(row).not.toContainText("R55");
    });

    await test.step("the sheet folds to the screen without a sideways scroll", async () => {
      const scroller = dialog.locator(".rs-slip-scroll");
      const size = page.viewportSize();
      for (const width of [1100, 800, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await expect
          .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth), {
            message: `${width}px`,
          })
          .toBeLessThanOrEqual(1);
      }
      if (size) await page.setViewportSize(size);
    });

    await test.step("fill the slip", async () => {
      await fillRequired(page, dialog, no, c.ceramic, c.supplier);
      await dialog.getByLabel("Màu thân gần").fill("a2");
      await expect(dialog.getByLabel("Màu thân gần")).toHaveValue("A2");
      await dialog.getByRole("checkbox", { name: c.finishLines[0].name }).check();
      await chooseOption(page, dialog, "Kiểu nhịp", c.rhythm.name);
      await chooseOption(page, dialog, "Khớp cắn", c.bite.name);
      await dialog.getByLabel("Yêu cầu", { exact: true }).fill("Làm sát nướu");
      await expect(dialog.getByRole("status")).toHaveText("Phiếu đã đủ thông tin.");
    });

    await dialog.getByRole("button", { name: "Tạo phiếu Labo" }).click();
    // Back on the patient's own Labo tab, not /labo (owner, 2026-11-10).
    await expect(page).toHaveURL(new RegExp(`/patient/${patientId}\\?.*tab=labo`));
    await expect(slipDialog(page)).toBeHidden();
    const row = page.locator(".pd-pane tbody tr.ant-table-row").filter({ hasText: shown }).first();
    await expect(row).toContainText(c.ceramic.name);
    await expect(row).not.toContainText("trên implant");
    await expect(row).toContainText("Đã gửi");
    await expect(row.locator(".pd-labo-code")).toHaveText(shown);

    await test.step("stored once per tooth, no plan, the supplier picked", async () => {
      const [made] = await ordersOf(page, patientId);
      const order = await readBack(page, made.id);
      expect(order.layout).toBe(Layout.RequestSlip);
      expect(order.labSlipNo).toBe(no);
      expect(order.caseType).toBe(CaseType.New);
      expect(order.status).toBe(LaboStatus.Sent);
      expect(order.treatmentServiceId).toBeNull();
      expect(order.treatmentStageId).toBeNull();
      expect(order.supplierName).toBe(c.supplier.name);
      // Rich text since R-1212: Quill keeps the words in a paragraph, spaces as &nbsp;.
      expect((order.notes ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ")).toBe("Làm sát nướu");
      expect(order.teeth.map((tooth) => tooth.toothNumber).sort()).toEqual([16, 17]);
      expect([order.rhythmName, order.biteName]).toEqual([c.rhythm.name, c.bite.name]);
      for (const tooth of order.teeth) {
        expect(tooth.restorations.map((r) => [r.materialId, r.onImplant])).toEqual([
          [c.ceramic.id, false],
        ]);
        expect(tooth.shadeZones?.bodyMesial).toBe("A2");
        expect(tooth.finishLineIds).toEqual([c.finishLines[0].id]);
        expect([tooth.rhythmId, tooth.biteId]).toEqual([c.rhythm.id, c.bite.id]);
      }
    });

    await test.step("Xem shows the slip's facts and the new print sheet", async () => {
      await page.goto(`/labo?branchId=${BRANCH_ONE}`);
      const again = page
        .locator(".bd-labo-screen tbody tr.ant-table-row")
        .filter({ hasText: shown })
        .first();
      await again.getByRole("button", { name: "Xem", exact: true }).click();
      const detail = page.getByRole("dialog").filter({ hasText: shown });
      for (const fact of [c.ceramic.name, c.rhythm.name, c.bite.name]) await expect(detail).toContainText(fact);
      await expect(detail).not.toContainText("trên implant");
      await expect(detail.getByRole("button", { name: "In Phiếu Labo" })).toBeVisible();

      const sheet = page.locator(".pd-slip-print");
      await expect(sheet).toContainText("PHIẾU YÊU CẦU LABO");
      await expect(sheet).toContainText(`Mã số: ${shown}`);
      for (const fact of [c.finishLines[0].name, c.rhythm.name, c.bite.name]) await expect(sheet).toContainText(fact);
      expect((await sheet.locator(".is-picked").allTextContents()).sort()).toEqual(["16", "17"]);
    });

    await test.step("In Phiếu Labo prints one A4 page whatever paper the printer offers", async () => {
      // A PDF printer's default paper is small: the sheet used to reflow onto
      // three pages there. Only the browser's own print dialog is skipped.
      await page.evaluate(() => {
        window.print = () => undefined;
      });
      const detail = page.getByRole("dialog").filter({ hasText: shown });
      await detail.getByRole("button", { name: "In Phiếu Labo" }).click();
      const pdf = await page.pdf({ width: "105mm", height: "148mm", preferCSSPageSize: true });
      expect(pdfShape(pdf)).toEqual({ pages: 1, size: [595, 842] });
    });
  });

  test("Yêu cầu is what Tạo phiếu Labo waits on; Răng, Dịch vụ / Vật liệu and Màu răng may stay empty (R-1355)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "r1351");
    const no = await nextSlipNo(page, patientId);
    const dialog = await startSlip(page, patientId);
    const send = dialog.getByRole("button", { name: "Tạo phiếu Labo" });
    const request = dialog.locator(".rs-sec").filter({ has: page.getByLabel("Yêu cầu", { exact: true }) });

    await test.step("the three parts read Không bắt buộc, Yêu cầu keeps its star", async () => {
      for (const part of [dialog.locator(".rs-teeth").locator(".."), dialog.locator(".rs-shade").locator("..")]) {
        await expect(part.locator(".rs-sech")).toContainText("Không bắt buộc");
        await expect(part.locator(".rs-sech .rs-req")).toHaveCount(0);
      }
      await expect(request.locator(".rs-sech .rs-req")).toHaveText("*");
      await expect(request.locator(".rs-sech")).toContainText("Chưa nhập");
    });

    await test.step("Nhà cung cấp, bác sĩ and Ngày nhận filled, an empty Yêu cầu still blocks the slip", async () => {
      await pickSupplier(page, dialog, c.supplier.name);
      await expectSlipNo(dialog, shownSlipNo(no));
      await dialog.getByLabel("Bác sĩ chỉ định").click();
      await page.locator(".ant-select-dropdown:visible .ant-select-item-option").first().click();
      await typeDate(dialog.getByLabel("Ngày nhận dự kiến"), stamp(5));
      await expect(dialog.getByRole("status")).toContainText("Chưa nhập yêu cầu");
      await expect(send).toBeDisabled();
      // Spaces are no Yêu cầu either.
      await dialog.getByLabel("Yêu cầu", { exact: true }).fill("   ");
      await expect(send).toBeDisabled();
    });

    await test.step("no teeth, Dịch vụ / Vật liệu or Màu răng: Yêu cầu alone sends it", async () => {
      await expect(restorationRows(dialog).box.getByRole("radio", { checked: true })).toHaveCount(0);
      await dialog.getByLabel("Yêu cầu", { exact: true }).fill("Làm mão theo mẫu hàm");
      await expect(request.locator(".rs-sech")).toContainText("Đã nhập");
      await expect(dialog.getByRole("status")).toHaveText("Phiếu đã đủ thông tin.");
      await send.click();
      await expect(slipDialog(page)).toBeHidden();
    });

    await test.step("stored with no teeth, quantity 1, read back with its own GET", async () => {
      const order = await readBack(page, (await sentOrder(page, patientId, no)).id);
      expect(order.status).toBe(LaboStatus.Sent);
      expect(order.teeth).toEqual([]);
      expect(order.quantity).toBe(1);
      expect(order.restorations).toEqual([]);
      expect((order.notes ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ")).toBe("Làm mão theo mẫu hàm");
    });

    await test.step("after a reload, the patient's Labo list still holds it", async () => {
      await page.reload();
      await expect(patientRow(page, shownSlipNo(no)).locator(".pd-labo-code")).toHaveText(shownSlipNo(no));
    });
  });

  test("the Mã số previewed is taken by another slip meanwhile: the save takes the next one (R-1288)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "race");
    const previewed = await nextSlipNo(page, patientId);
    const dialog = await startSlip(page, patientId);
    await fillRequired(page, dialog, previewed, c.ceramic, c.supplier);

    // Someone else's slip for the same patient lands first and takes that number.
    const other = await save(page, fullSlip(c, patientId, ""));
    expect(other.status, other.text).toBe(200);
    expect(other.body.labSlipNo).toBe(previewed);

    await dialog.getByRole("button", { name: "Tạo phiếu Labo" }).click();
    await expect(page).toHaveURL(new RegExp(`/patient/${patientId}\\?.*tab=labo`));
    await expect(slipDialog(page)).toBeHidden();
    const next = previewed.replace(/-001$/, "-002");
    expect(next).not.toBe(previewed);
    const made = await sentOrder(page, patientId, next);
    expect(made.id).not.toBe(other.body.id);
    await expect(patientRow(page, shownSlipNo(next)).locator(".pd-labo-code")).toHaveText(shownSlipNo(next));
  });

  /** R-1106 carried onto the Phiếu yêu cầu: kept by the owner's F-91 decisions. */
  test("a tooth another order of the patient is still making is flagged, not blocked", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "prior");
    const earlierNo = slipNo("prior-a");
    const earlier = await save(page, fullSlip(c, patientId, earlierNo, { teeth: [16] }));
    expect(earlier.status, earlier.text).toBe(200);

    const dialog = await startSlip(page, patientId);
    const no = await nextSlipNo(page, patientId);
    await fillRequired(page, dialog, no, c.ceramic, c.supplier);

    // R16 sits on the earlier order: the box names it, R17 is not in it.
    const warning = dialog.locator(".pd-labo-prior");
    await expect(warning.locator(".pd-labo-prior-order")).toHaveCount(1);
    await expect(warning).toContainText("R16 đã có phiếu Labo trước đó");
    await expect(warning.locator(".pd-labo-prior-code")).toHaveText(earlierNo);
    await expect(warning).not.toContainText("R17");

    // «Xem phiếu» opens the earlier order on top; the slip being made stays.
    await warning.getByRole("button", { name: /Xem phiếu/ }).click();
    const detail = page.locator(".pd-labo-detail-dialog");
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(dialog).toBeVisible();
    await expectSlipNo(dialog, shownSlipNo(no));

    // Only a warning: Tạo phiếu Labo still sends it.
    await dialog.getByRole("button", { name: "Tạo phiếu Labo" }).click();
    await expect(page).toHaveURL(new RegExp(`/patient/${patientId}\\?.*tab=labo`));
    // The slip was opened from this very tab, so the URL says nothing: wait for the order.
    const made = await sentOrder(page, patientId, no);
    expect(made.status).toBe(LaboStatus.Sent);
  });

  test("a draft reopens refilled under its own Mã số; a sent slip opens locked with Hủy phiếu and In phiếu", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "lock");
    const draft = await save(page, {
      patientId,
      dentistId: c.dentistId,
      teeth: [21],
      zones: { incisalDistal: "B1" },
      restorations: [{ materialId: c.alloy.id, onImplant: false }],
      submit: false,
    });
    expect(draft.status, draft.text).toBe(200);
    const sentNo = slipNo("lock");
    const sent = await save(page, fullSlip(c, patientId, sentNo));
    expect(sent.status, sent.text).toBe(200);

    await openLaboTab(page, patientId);

    await test.step("the draft comes back as it was left", async () => {
      await patientRow(page, shownSlipNo(draft.body.labSlipNo!))
        .getByRole("button", { name: "Xem chi tiết" })
        .click();
      const dialog = slipDialog(page);
      await expectSlipNo(dialog, shownSlipNo(draft.body.labSlipNo!));
      await expect(dialog.locator(".rs-teeth .pd-labo-toothchip")).toHaveText(["R21"]);
      await expect(dialog.getByLabel("Màu rìa cắn xa")).toHaveValue("B1");
      const rows = restorationRows(dialog);
      await expect(rows.service(c.alloy.groupName)).toBeChecked();
      await expect(rows.chips).toHaveText([`${c.alloy.name}×`]);
      await expect(dialog.getByRole("textbox", { name: "Địa chỉ nhà cung cấp" })).toHaveText("Chọn nhà cung cấp trước");
      await expect(dialog.getByRole("button", { name: "Lưu nháp" })).toBeEnabled();
      await dialog.getByRole("button", { name: "Huỷ", exact: true }).click();
      await expect(dialog).toBeHidden();
    });

    await test.step("the sent slip is the same sheet, shut", async () => {
      // A sent order opens on the step it waits on; Đặt hàng is one tab back.
      await patientRow(page, sentNo).getByRole("button", { name: "Xem chi tiết" }).click();
      await page.getByRole("dialog").getByRole("tab", { name: "Đặt hàng" }).click();
      const dialog = slipDialog(page);
      await expectSlipNo(dialog, sentNo);
      await expect(
        dialog.locator(".rs-teeth").getByRole("button", { name: "Chọn răng", exact: true }),
      ).toHaveCount(0);
      await expect(dialog.locator(".rs-teeth")).toContainText("R16");
      await expect(dialog.getByRole("button", { name: "Hủy phiếu" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "In Phiếu Labo" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Tạo phiếu Labo" })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Lưu nháp" })).toHaveCount(0);
    });
  });

  test("Dịch vụ is one radio, Vật liệu any of its materials: searched, chipped, filtered, let go with another Dịch vụ (P1311)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "pick");
    const id = runId();
    const second = await newMaterial(page, c.groups.ceramic, `Emax e2e ${id}`);
    const dialog = await startSlip(page, patientId);
    const rows = restorationRows(dialog);

    await test.step("the branch's Dịch vụ are offered, none fixed (R-1340); Vật liệu waits for one", async () => {
      for (const service of [c.groups.ceramic, c.groups.alloy, c.groups.implantOther]) {
        await expect(rows.service(service.name)).toHaveCount(1);
      }
      await expect(rows.materials).toHaveCount(0);
      await expect(rows.empty).toHaveText("Chọn dịch vụ trước");
      await expect(rows.search).toBeDisabled();
      await expect(dialog.getByText("Trên implant", { exact: true })).toHaveCount(0);
    });

    await test.step("two materials of one Dịch vụ, found by an accent-blind search, shown as chips", async () => {
      await pickRestoration(page, dialog, c.ceramic);
      await rows.search.fill(`emax E2E ${id}`.toUpperCase());
      await expect(rows.materials).toHaveCount(1);
      await rows.material(second.name).check();
      await rows.search.fill(`khong co ${id}`);
      await expect(rows.empty).toHaveText(`Không tìm thấy vật liệu "khong co ${id}".`);
      await rows.search.fill("");
      await expect(rows.chips).toHaveText([`${c.ceramic.name}×`, `${second.name}×`]);
    });

    await test.step("Đã chọn lists only the picks; a chip's × lets one go; Bỏ chọn tất cả all of them", async () => {
      await rows.filter.getByRole("button", { name: "Đã chọn (2)" }).click();
      // In the catalog's order, not the order they were picked.
      await expect(rows.materials).toHaveCount(2);
      await expect(rows.materials.filter({ hasText: c.ceramic.name })).toHaveCount(1);
      await expect(rows.materials.filter({ hasText: second.name })).toHaveCount(1);
      await rows.box.getByRole("button", { name: `Bỏ ${second.name}` }).click();
      await expect(rows.materials).toHaveText([c.ceramic.name]);
      await rows.box.getByRole("button", { name: "Bỏ chọn tất cả" }).click();
      await expect(rows.chips).toHaveCount(0);
      await expect(rows.empty).toHaveText("Chưa chọn vật liệu nào.");
      await rows.filter.getByRole("button", { name: /^Tất cả/ }).click();
    });

    await test.step("another Dịch vụ lets every pick go", async () => {
      await pickRestoration(page, dialog, c.ceramic);
      await pickRestoration(page, dialog, second);
      await rows.service(c.groups.alloy.name).check();
      await expect(rows.chips).toHaveCount(0);
      await expect(rows.materials.filter({ hasText: c.ceramic.name })).toHaveCount(0);
      await rows.service(c.groups.ceramic.name).check();
      await pickRestoration(page, dialog, c.ceramic);
      await pickRestoration(page, dialog, second);
    });

    await test.step("sent with both on every tooth, both read back on the reopened slip", async () => {
      const no = await nextSlipNo(page, patientId);
      // fillRequired ticks the ceramic again, which it already holds.
      await fillRequired(page, dialog, no, c.ceramic, c.supplier);
      await expect(rows.chips).toHaveCount(2);
      await dialog.getByRole("button", { name: "Tạo phiếu Labo" }).click();
      const made = await sentOrder(page, patientId, no);
      const order = await readBack(page, made.id);
      for (const tooth of order.teeth)
        expect(tooth.restorations.map((r) => r.materialId).sort()).toEqual([c.ceramic.id, second.id].sort());
      expect([order.rhythmName, order.biteName]).toEqual([null, null]);

      await patientRow(page, shownSlipNo(no)).getByRole("button", { name: "Xem chi tiết" }).click();
      await page.getByRole("dialog").getByRole("tab", { name: "Đặt hàng" }).click();
      const again = restorationRows(slipDialog(page));
      await expect(again.chips).toHaveText([c.ceramic.name, second.name], { useInnerText: true });
      await expect(slipDialog(page).getByRole("textbox", { name: "Địa chỉ nhà cung cấp" })).not.toHaveText(
        "Chọn nhà cung cấp trước",
      );
    });
  });

  test("Nhà cung cấp (Labo) is required; its + makes one, picks it and shows its address and Liên hệ (P1311)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const patientId = await newPatient(page, "sup");
    const dialog = await startSlip(page, patientId);
    const no = await nextSlipNo(page, patientId);
    await fillRequired(page, dialog, no, c.ceramic, c.supplier);
    await expect(dialog.getByRole("status")).toHaveText("Phiếu đã đủ thông tin.");

    const name = `NCC slip e2e ${runId()}`;
    await dialog.getByRole("button", { name: "Thêm nhà cung cấp mới" }).click();
    const create = page.getByRole("dialog").filter({ hasNot: page.locator(".rs-slip") }).last();
    await create.getByRole("textbox", { name: /^Tên nhà cung cấp/ }).fill(name);
    await create.getByRole("textbox", { name: /^Email/ }).fill("ncc-slip@example.com");
    await create.getByRole("textbox", { name: /^Số điện thoại/ }).fill("0912345678");
    await create.getByRole("textbox", { name: /^Địa chỉ/ }).fill("12 Lê Lợi");
    await create.getByRole("button", { name: /Lưu/ }).click();
    await expect(create).toBeHidden({ timeout: 10_000 });

    const select = dialog.locator(".rs-supplier .ant-select");
    await expect(select).toContainText(name);
    await expect(dialog.getByRole("textbox", { name: "Địa chỉ nhà cung cấp" })).toContainText("12 Lê Lợi");
    // No phone line under the address: the BA never asked for one (R-1228).
    await expect(dialog.getByText("0912345678")).toHaveCount(0);

    await dialog.getByRole("button", { name: "Tạo phiếu Labo" }).click();
    const made = await sentOrder(page, patientId, no);
    expect(made.supplierName).toBe(name);
  });

  test("Địa chỉ nha khoa reads the branch's Thông tin phòng khám under Nha khoa; Ngày gửi / Ngày nhận share the supplier's row (P1311, R-1227, R-1228)", async ({
    page,
  }) => {
    const res = await call<{ items: { id: string; address: string | null; provinceId: string | null }[] }>(
      page,
      "/api/v1/app/clinic-branches/accessible",
    );
    expect(res.status).toBe(200);
    const branch = res.body.items?.find((one) => one.id === BRANCH_ONE);
    const street = branch?.address?.trim();
    expect(street, "BD-001 needs an address in Cấu hình › Thông tin phòng khám").toBeTruthy();

    const c = await slipCatalog(page);
    const dialog = await startSlip(page, await newPatient(page, "addr"));
    const clinicAddress = dialog.getByRole("textbox", { name: "Địa chỉ nha khoa" });
    // Shown before any supplier is picked: it is the clinic's, not the supplier's.
    await expect(clinicAddress).toContainText(street ?? "");
    if (branch?.provinceId) await expect(clinicAddress).toContainText(`${street}, `);
    const shown = (await clinicAddress.textContent()) ?? "";

    await pickSupplier(page, dialog, c.supplier.name);
    await expect(dialog.getByRole("textbox", { name: "Địa chỉ nhà cung cấp" })).not.toHaveText("Chọn nhà cung cấp trước");
    await expect(clinicAddress).toHaveText(shown);

    // BA 2026-11-13 (R-1228): both addresses stay read-only; Địa chỉ nha khoa sits
    // right under Nha khoa, and Ngày gửi / Ngày nhận dự kiến share the supplier's row.
    const supplierAddress = dialog.getByRole("textbox", { name: "Địa chỉ nhà cung cấp" });
    await expect(clinicAddress).toHaveAttribute("aria-readonly", "true");
    await expect(supplierAddress).toHaveAttribute("aria-readonly", "true");
    await page.setViewportSize({ width: 1440, height: 900 });
    const boxOf = async (target: Locator, name: string) => {
      const found = await target.boundingBox();
      expect(found, name).not.toBeNull();
      return found ?? { x: 0, y: 0, width: 0, height: 0 };
    };
    const clinic = await boxOf(dialog.getByRole("textbox", { name: "Nha khoa", exact: true }), "Nha khoa");
    const under = await boxOf(clinicAddress, "Địa chỉ nha khoa");
    const supplierRow = await boxOf(supplierAddress, "Địa chỉ nhà cung cấp");
    expect(Math.abs(under.x - clinic.x)).toBeLessThan(2);
    expect(Math.abs(under.width - clinic.width)).toBeLessThan(2);
    expect(under.y).toBeGreaterThan(clinic.y + clinic.height);
    expect(under.y + under.height).toBeLessThan(supplierRow.y);
    for (const day of ["Ngày gửi", "Ngày nhận dự kiến"]) {
      const at = await boxOf(dialog.getByLabel(day, { exact: true }).first(), day);
      expect(Math.abs(at.y + at.height / 2 - (supplierRow.y + supplierRow.height / 2)), day).toBeLessThan(6);
    }
  });

  test("Dịch vụ Labo: a Dịch vụ is added, renamed, refused deletion while it holds a material, then deleted (P1311)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    await page.goto(`/labo/service-material?branchId=${BRANCH_ONE}`);
    await assertRealApiTraffic(page, "/labo-materials");
    await expect(page.getByRole("link", { name: "Dịch vụ Labo", exact: true })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Danh mục dịch vụ" });
    const id = runId();
    const first = `Veneer UI ${id}`;
    const renamed = `Veneer sứ UI ${id}`;

    await test.step("no Dịch vụ is fixed any more: each offers its commands (R-1340)", async () => {
      for (const name of [c.groups.ceramic.name, c.groups.alloy.name, c.groups.implantOther.name]) {
        const row = nav.locator(".bd-group-row").filter({ has: page.getByText(name, { exact: true }) });
        await expect(row).toHaveCount(1);
        await expect(row.getByRole("button", { name: "Thêm thao tác" })).toHaveCount(1);
      }
    });

    await test.step("+ adds a Dịch vụ, Chỉnh sửa renames it", async () => {
      await page.getByRole("button", { name: "Thêm dịch vụ" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: /^Tên dịch vụ/ }).fill(first);
      await dialog.getByRole("button", { name: /Lưu/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
      const row = nav.locator(".bd-group-row").filter({ hasText: first });
      await expect(row).toHaveCount(1);

      await row.getByRole("button", { name: "Thêm thao tác" }).click();
      await page.getByRole("menuitem", { name: "Chỉnh sửa" }).click();
      await dialog.getByRole("textbox", { name: /^Tên dịch vụ/ }).fill(renamed);
      await dialog.getByRole("button", { name: /Lưu/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
      await page.reload();
      await expect(nav.locator(".bd-group-row").filter({ hasText: renamed })).toHaveCount(1);
    });

    await test.step("Xoá is refused while the Dịch vụ holds a material, done once it is empty", async () => {
      const service = (await laboServices(page)).find((one) => one.name === renamed);
      expect(service, renamed).toBeTruthy();
      const material = await newMaterial(page, { id: service!.id, name: renamed }, `Lithium UI ${id}`);
      const row = nav.locator(".bd-group-row").filter({ hasText: renamed });
      const remove = async () => {
        await row.getByRole("button", { name: "Thêm thao tác" }).click();
        await page.getByRole("menuitem", { name: "Xoá" }).click();
        await page.getByRole("dialog", { name: "Xác nhận xoá dịch vụ" }).getByRole("button", { name: /Xoá$/ }).click();
      };
      await remove();
      await expect(page.getByText("Dịch vụ còn vật liệu, hãy xoá hoặc chuyển các vật liệu trước khi xoá dịch vụ.")).toBeVisible();
      await expect(row).toHaveCount(1);
      await page.keyboard.press("Escape");

      const gone = await call(page, `/api/v1/app/labo-materials/${material.id}`, { method: "DELETE", branchId: BRANCH_ONE });
      expect(gone.status, gone.text).toBeLessThan(300);
      await page.reload();
      await remove();
      await expect(row).toHaveCount(0);
      expect((await laboServices(page)).some((one) => one.name === renamed)).toBe(false);
    });
  });

  test("a material of Dịch vụ Labo takes a unique Mã and its Trạng thái is switched in the table (P1011)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    await page.goto(`/labo/service-material?branchId=${BRANCH_ONE}`);
    await assertRealApiTraffic(page, "/labo-materials");

    await test.step("the head shows the Dịch vụ's name alone, no group code (R-1340)", async () => {
      const nav = page.getByRole("navigation", { name: "Danh mục dịch vụ" });
      await nav.getByText(c.groups.alloy.name, { exact: true }).click();
      await expect(page.locator(".bd-labo-material-title")).toHaveText(c.groups.alloy.name);
      await expect(page.locator(".bd-labo-material-hint")).toHaveText(
        "Nhóm = Dịch vụ trên phiếu · Vật liệu = chọn sau khi chọn Dịch vụ",
      );
    });

    const code = `UI-${runId()}`.slice(0, 50);
    const name = `Vật liệu UI ${runId()}`;
    await test.step("Tạo vật liệu with a Mã; the same Mã again is refused", async () => {
      await page.getByRole("button", { name: "Tạo vật liệu" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: /^Mã/ }).fill(code);
      await dialog.getByRole("textbox", { name: /^Tên vật liệu/ }).fill(name);
      await dialog.getByRole("button", { name: /Lưu/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });

      await page.getByRole("button", { name: "Tạo vật liệu" }).click();
      await dialog.getByRole("textbox", { name: /^Mã/ }).fill(c.alloy.code);
      await dialog.getByRole("textbox", { name: /^Tên vật liệu/ }).fill(`${name} 2`);
      await dialog.getByRole("button", { name: /Lưu/ }).click();
      await expect(page.getByText(`Mã vật liệu ${c.alloy.code} đã tồn tại.`)).toBeVisible();
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
    });

    await test.step("found by its Mã, switched off, still off after a reload", async () => {
      const search = page.getByRole("textbox", { name: "Tìm kiếm vật liệu" });
      await search.fill(code.toLowerCase());
      const row = page.locator("tbody tr.ant-table-row").filter({ hasText: name });
      await expect(row).toHaveCount(1);
      await expect(row.locator(".bd-labo-material-code")).toHaveText(code);
      await row.getByRole("switch", { name: `Trạng thái ${name}` }).click();
      await expect(row).toContainText("Ngừng");

      await page.reload();
      await page.getByRole("navigation", { name: "Danh mục dịch vụ" }).getByText(c.groups.alloy.name, { exact: true }).click();
      await page.getByRole("textbox", { name: "Tìm kiếm vật liệu" }).fill(code);
      const again = page.locator("tbody tr.ant-table-row").filter({ hasText: name });
      await expect(again.getByRole("switch", { name: `Trạng thái ${name}` })).not.toBeChecked();
      await expect(again).toContainText("Ngừng");
    });

    await test.step("the stored row says so", async () => {
      const res = await call<Paged<{ code: string; name: string; isActive: boolean; taxonomyId: string }>>(
        page,
        `/api/v1/app/labo-materials?ClinicBranchId=${BRANCH_ONE}&Filter=${encodeURIComponent(code)}&MaxResultCount=10`,
        { branchId: BRANCH_ONE },
      );
      expect(res.status, res.text).toBe(200);
      expect(res.body.items).toEqual([
        expect.objectContaining({ code, name, isActive: false, taxonomyId: c.groups.alloy.id }),
      ]);
    });
  });

  test("a material switched to Ngừng is not offered on a new slip (P1011)", async ({
    page,
  }) => {
    const c = await slipCatalog(page);
    const stopped = await newMaterial(page, c.groups.ceramic, `Ngừng e2e ${runId()}`);
    const set = await call(page, `/api/v1/app/labo-materials/${stopped.id}/active`, {
      method: "PUT",
      branchId: BRANCH_ONE,
      json: { isActive: false },
    });
    expect(set.status, set.text).toBe(200);

    const dialog = await startSlip(page, await newPatient(page, "stop"));
    const rows = restorationRows(dialog);
    await rows.service(c.groups.ceramic.name).check();
    await expect(rows.materials.filter({ hasText: c.ceramic.name })).toHaveCount(1);
    await expect(rows.materials.filter({ hasText: stopped.name })).toHaveCount(0);
    await rows.search.fill(stopped.name);
    await expect(rows.materials).toHaveCount(0);
    await rows.search.fill(c.ceramic.name);
    await expect(rows.materials).toHaveCount(1);
  });
});
