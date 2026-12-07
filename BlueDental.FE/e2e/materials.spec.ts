import { expect, test } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";

/**
 * Feature: Vật tư — the three sections the reference gives it.
 *
 * Real stack only: real login, real ASP.NET Core API, real PostgreSQL. No
 * page.route(), no fulfilled responses.
 */
test.describe("Vật tư", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("opens on Vật tư phòng khám and offers all three sections", async ({ page }) => {
    await page.goto("/materials");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    // A bare /materials lands on the first section, as the reference does.
    for (const label of ["Vật tư phòng khám", "Phân bổ vật tư", "Phòng ban"]) {
      await expect(page.getByRole("link", { name: label })).toBeVisible();
    }

    await expect(page.getByText("Nhóm vật tư")).toBeVisible();
    await expect(page.getByRole("button", { name: /Sync data hệ thống/ })).toBeDisabled();
  });

  test("files a material under a group and both survive a reload", async ({ page }) => {
    const id = runId();
    const groupName = `NHÓM VT E2E ${id}`;
    const materialName = `Vật tư E2E ${id}`;

    await page.goto("/materials/clinic");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    // ── Group ──────────────────────────────────────────────────────────────
    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();

    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();

    // Creating a group selects it, which is what unlocks "Thêm vật tư".
    await expect(page.getByRole("button", { name: groupName })).toHaveAttribute(
      "aria-current",
      "true",
    );

    // ── Material ───────────────────────────────────────────────────────────
    const addMaterial = page.getByRole("button", { name: /Thêm vật tư/ });
    await expect(addMaterial).toBeEnabled();
    await addMaterial.click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Tên vật tư/).fill(materialName);
    await dialog.getByLabel(/Số lượng/).fill("25");
    await dialog.getByLabel(/Nhà sản xuất/).fill("E2E Supplier");
    await dialog.getByLabel(/Xuất xứ/).fill("Việt Nam");
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const row = page.getByRole("row", { name: new RegExp(materialName) });
    await expect(row).toBeVisible();
    // It was filed under the group the panel had selected.
    await expect(row).toContainText(groupName);
    await expect(row).toContainText("25");

    // It survives a reload — the material reached PostgreSQL.
    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(materialName) })).toBeVisible();
  });

  test("creates a department that survives a reload", async ({ page }) => {
    const id = runId();
    const departmentName = `PHÒNG BAN E2E ${id}`;

    await page.goto("/materials/department");
    await assertRealApiTraffic(page, "/api/v1/app/departments");

    await expect(page.getByPlaceholder("Tìm phòng ban...")).toBeVisible();
    // Nothing is selected yet, so the table says to pick one.
    await expect(page.getByText("Chọn phòng ban để xem vật tư đã phân bổ")).toBeVisible();

    await page.getByRole("button", { name: "Tạo phòng ban" }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Tên phòng ban/).fill(departmentName);
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    // Creating one selects it, so the table turns to that department's issues.
    const row = page.getByRole("button", { name: departmentName });
    await expect(row).toHaveAttribute("aria-current", "true");
    await expect(page.getByText("Chọn phòng ban để xem vật tư đã phân bổ")).toBeHidden();

    // It survives a reload — the department reached PostgreSQL.
    await page.reload();
    await expect(page.getByRole("button", { name: departmentName })).toBeVisible();

    // Deleting one asks first, here as in the material panel.
    await page.locator(`[data-group-menu="${departmentName}"]`).click();
    await page.getByRole("menuitem", { name: "Xoá" }).click();

    const confirm = page.getByRole("dialog");
    await expect(confirm).toContainText(departmentName);
    await confirm.getByRole("button", { name: /Xoá/ }).click();

    await expect(page.getByRole("button", { name: departmentName })).toBeHidden({
      timeout: 10_000,
    });
  });

  test("saves a material with no quantity, and finds it however it is typed", async ({
    page,
  }) => {
    const id = runId();
    const groupName = `NHÓM VT E2E ${id}`;
    // Mixed case and a word order the row does not use, so a naive
    // Contains() on the raw term cannot match it.
    const materialName = `Găng Tay E2E ${id}`;

    await page.goto("/materials/clinic");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("button", { name: groupName })).toHaveAttribute(
      "aria-current",
      "true",
    );

    // "Số lượng" is optional on the reference's form. Receiving nothing is not
    // a receipt, so this must record the dates and leave stock at zero rather
    // than failing the save.
    await page.getByRole("button", { name: /Thêm vật tư/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Tên vật tư/).fill(materialName);
    await dialog.getByLabel(/Số lượng/).fill("");
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const row = page.getByRole("row", { name: new RegExp(materialName) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("0");

    // Padded, lowercased and without marks — the server still finds it. The
    // words keep the name's order: they are one phrase since R-1368.
    await page.getByPlaceholder("Tìm kiếm").fill(`  gang tay e2e ${id}  `);
    await expect(page.getByRole("row", { name: new RegExp(materialName) })).toBeVisible();
  });

  test("Sửa vật tư saves every box it shows, and they survive a reload (R-1375)", async ({
    page,
  }) => {
    const id = runId();
    const groupName = `NHÓM SỬA E2E ${id}`;
    const materialName = `Vật tư sửa E2E ${id}`;

    await page.goto("/materials/clinic");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("button", { name: groupName })).toHaveAttribute(
      "aria-current",
      "true",
    );

    await page.getByRole("button", { name: /Thêm vật tư/ }).click();
    const addDialog = page.getByRole("dialog");
    await addDialog.getByLabel(/^Tên vật tư/).fill(materialName);
    await addDialog.getByLabel(/Số lượng/).fill("25");
    await addDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(addDialog).toBeHidden({ timeout: 10_000 });

    const row = () => page.getByRole("row", { name: new RegExp(materialName) });
    await expect(row()).toContainText("25");

    // A masked DD/MM/YYYY input: clicked at its left edge the day is selected,
    // and typing the digits walks day, month and year.
    const typeDate = async (label: RegExp, digits: string) => {
      const input = page.getByRole("dialog").getByLabel(label);
      await input.click({ position: { x: 6, y: 10 } });
      await input.pressSequentially(digits);
      await input.press("Enter");
    };

    const openEdit = async () => {
      await row().getByRole("button", { name: `Chỉnh sửa ${materialName}` }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel(/^Tên vật tư/)).toHaveValue(materialName);
      return dialog;
    };

    // ── Edit every box the form shows ─────────────────────────────────────
    let dialog = await openEdit();

    // Not a number: refused on the form, nothing sent.
    await dialog.getByLabel(/Số lượng/).fill("abc");
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog.getByText("Số lượng phải là số không âm")).toBeVisible();

    await dialog.getByLabel(/Số lượng/).fill("40");
    await dialog.getByLabel(/Cảnh báo hết hạn/).fill("7");
    await dialog.getByLabel(/Nhà sản xuất/).fill("NCC sửa");
    await dialog.getByLabel(/Giá nhập/).fill("120000");
    await typeDate(/Ngày nhập kho/, "01122026");
    await typeDate(/Hạn sử dụng/, "31122027");

    const saved = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes("/api/v1/app/inventory-items/"),
    );
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    expect((await saved).status()).toBe(200);
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const expectEdited = async () => {
      await expect(row()).toContainText("40");
      await expect(row()).toContainText("7 ngày");
      await expect(row()).toContainText("01/12/2026");
      await expect(row()).toContainText("31/12/2027");
      await expect(row()).toContainText("NCC sửa");
      await expect(row()).toContainText("120.000");
    };
    await expectEdited();

    // It reached PostgreSQL: a reload reads it back, and so does the form.
    await page.reload();
    await expectEdited();

    dialog = await openEdit();
    await expect(dialog.getByLabel(/Số lượng/)).toHaveValue("40");
    await expect(dialog.getByLabel(/Cảnh báo hết hạn/)).toHaveValue("7");
    await expect(dialog.getByLabel(/Ngày nhập kho/)).toHaveValue("01/12/2026");
    await expect(dialog.getByLabel(/Hạn sử dụng/)).toHaveValue("31/12/2027");

    // Stock counted down to nothing is a correction, not a refused movement.
    await dialog.getByLabel(/Số lượng/).fill("0");
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await page.reload();
    dialog = await openEdit();
    await expect(dialog.getByLabel(/Số lượng/)).toHaveValue("0");
  });

  test("asks before deleting a material group", async ({ page }) => {
    const id = runId();
    const groupName = `NHÓM XOÁ E2E ${id}`;

    await page.goto("/materials/clinic");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("button", { name: groupName })).toBeVisible();

    const openDeleteMenu = async () => {
      await page.locator(`[data-group-menu="${groupName}"]`).click();
      await page.getByRole("menuitem", { name: "Xoá" }).click();
    };

    // Backing out leaves the group alone.
    await openDeleteMenu();
    const confirm = page.getByRole("dialog");
    await expect(confirm).toContainText(groupName);
    await confirm.getByRole("button", { name: "Huỷ" }).click();
    await expect(page.getByRole("button", { name: groupName })).toBeVisible();

    // Confirming removes it, and it stays gone after a reload.
    await openDeleteMenu();
    await page.getByRole("dialog").getByRole("button", { name: /Xoá/ }).click();
    await expect(page.getByRole("button", { name: groupName })).toBeHidden({
      timeout: 10_000,
    });

    await page.reload();
    await expect(page.getByRole("button", { name: groupName })).toBeHidden();
  });

  test("keeps a department's position as a position, not a description", async ({ page }) => {
    const id = runId();
    const later = `ZZ SAU ${id}`;
    const sooner = `ZZ TRUOC ${id}`;

    await page.goto("/materials/department");
    await assertRealApiTraffic(page, "/api/v1/app/departments");

    const create = async (name: string, position: string) => {
      await page.getByRole("button", { name: "Tạo phòng ban" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel(/Tên phòng ban/).fill(name);
      await dialog.getByLabel(/Số thứ tự/).fill(position);
      await dialog.getByRole("button", { name: /Lưu$/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    };

    // Created in the wrong order on purpose: the position, not the moment of
    // creation, decides where each lands.
    await create(later, "92");
    await create(sooner, "91");

    const positionsOf = async () => {
      const names = await page.locator(".bd-group-name").allInnerTexts();
      return [names.indexOf(sooner), names.indexOf(later)];
    };

    let [first, second] = await positionsOf();
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(second);

    // It survives a reload — the number reached its own column rather than
    // being written into the description.
    await page.reload();
    await expect(page.getByRole("button", { name: sooner })).toBeVisible();
    [first, second] = await positionsOf();
    expect(first).toBeLessThan(second);

    // Reopening shows the number back, which it could not if it had been lost.
    await page.locator(`[data-group-menu="${sooner}"]`).click();
    await page.getByRole("menuitem", { name: "Chỉnh sửa" }).click();
    await expect(page.getByRole("dialog").getByLabel(/Số thứ tự/)).toHaveValue("91");
  });

  test("Gộp số lượng vật tư swaps the table for a per-material summary", async ({
    page,
  }) => {
    await page.goto("/materials/department");
    await assertRealApiTraffic(page, "/api/v1/app/departments");

    // A seeded department that has been issued materials more than once.
    await page.getByRole("button", { name: "Phòng khám 1" }).click();

    const rows = page.locator(".ant-table-tbody tr.ant-table-row");
    await expect(rows.first()).toBeVisible();

    // The stylesheet upper-cases headings, and allInnerTexts reports what is
    // rendered — so compare on a common footing.
    const headings = async () =>
      (await page.locator(".ant-table thead th").allInnerTexts()).map((h) =>
        h.trim().toLocaleLowerCase("vi"),
      );

    expect(await headings()).toContain("sl được phát");

    // Read the detail out rather than assuming how much was seeded: other
    // tests issue and cancel vouchers, so the counts are not fixed.
    const detail = await rows.evaluateAll((list) =>
      list.map((row) => {
        const cells = [...row.querySelectorAll("td")].map((c) => c.textContent?.trim() ?? "");
        return { name: cells[2], quantity: Number(cells[3]) };
      }),
    );
    expect(detail.length).toBeGreaterThan(1);

    const perMaterial = new Map<string, { total: number; times: number }>();
    for (const line of detail) {
      const seen = perMaterial.get(line.name) ?? { total: 0, times: 0 };
      perMaterial.set(line.name, { total: seen.total + line.quantity, times: seen.times + 1 });
    }

    await page.getByRole("button", { name: "Gộp số lượng vật tư" }).click();

    // Not the same rows folded — a different table, asking different questions.
    await expect(rows).toHaveCount(perMaterial.size);
    expect(await headings()).toEqual([
      "vật tư",
      "tổng sl phân bổ",
      "tổng còn lại (đã duyệt)",
      "số lần phân bổ",
      "lần phân bổ gần nhất",
    ]);

    // Every material's total and count survive the crossing.
    const summary = await rows.evaluateAll((list) =>
      list.map((row) => {
        const cells = [...row.querySelectorAll("td")].map((c) => c.textContent?.trim() ?? "");
        return { name: cells[0], total: Number(cells[1]), times: cells[3] };
      }),
    );

    for (const line of summary) {
      const expected = perMaterial.get(line.name);
      expect(expected, `${line.name} should have been in the detail view`).toBeDefined();
      expect(line.total).toBe(expected!.total);
      expect(line.times).toBe(`${expected!.times} lần`);
    }

    // It is a view, not a write: turning it off brings the vouchers back.
    await page.getByRole("button", { name: "Gộp số lượng vật tư" }).click();
    await expect(rows).toHaveCount(detail.length);
    expect(await headings()).toContain("sl được phát");
  });

  test("issues a material to a department, and it lands on all three tabs", async ({
    page,
  }) => {
    const id = runId();
    const groupName = `NHÓM PB E2E ${id}`;
    const materialName = `Vật tư PB E2E ${id}`;
    const departmentName = `PB PHÒNG ${id}`;

    // ── A department to receive it ──────────────────────────────────────────
    await page.goto("/materials/department");
    await assertRealApiTraffic(page, "/api/v1/app/departments");

    await page.getByRole("button", { name: "Tạo phòng ban" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Tên phòng ban/).fill(departmentName);
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    // ── A material with stock to issue ──────────────────────────────────────
    await page.goto("/materials/clinic");
    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Tên phân loại/).fill(groupName);
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("button", { name: groupName })).toHaveAttribute(
      "aria-current",
      "true",
    );

    await page.getByRole("button", { name: /Thêm vật tư/ }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Tên vật tư/).fill(materialName);
    await dialog.getByLabel(/Số lượng/).fill("40");
    await dialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const row = page.getByRole("row", { name: new RegExp(materialName) });
    await expect(row).toContainText("40");

    // ── Tick it, name the department, issue 15 ──────────────────────────────
    await row.getByRole("checkbox").check();

    const bar = page.getByRole("region", { name: "Phân bổ vật tư đã chọn" });
    await expect(bar).toContainText("1 vật tư đã chọn");
    await expect(bar).toContainText(materialName);

    // Nothing can be issued until a department is named.
    await expect(bar.getByRole("button", { name: "Phân bổ", exact: true })).toBeDisabled();

    // antd renders a hidden a11y twin of every option, so clicking by role can
    // land on the unclickable one. Filtering and taking the active option is
    // both closer to what a person does and unambiguous.
    const department = bar.getByLabel("Phòng ban nhận");
    await department.click();
    await department.fill(departmentName);
    await expect(page.locator(`.ant-select-item-option[title="${departmentName}"]`)).toBeVisible();
    await department.press("Enter");
    await expect(bar).toContainText(departmentName);
    await bar.getByRole("button", { name: "Phân bổ", exact: true }).click();

    const allocate = page.getByRole("dialog");
    await expect(allocate).toContainText("Nhập số lượng phân bổ cho từng vật tư");
    // The stock is the cap, and the reference says so on the line itself.
    await expect(allocate).toContainText("Tồn kho:");
    await expect(allocate).toContainText("40");

    const quantity = allocate.getByLabel(`Số lượng phân bổ ${materialName}`);
    await quantity.fill("99");
    await expect(allocate).toContainText("Vượt tồn kho (40)");
    await expect(allocate.getByRole("button", { name: /Xác nhận/ })).toBeDisabled();

    await quantity.fill("15");
    await allocate.getByRole("button", { name: /Xác nhận/ }).click();
    await expect(allocate).toBeHidden({ timeout: 10_000 });

    // ── The clinic's shelf is 15 lighter ────────────────────────────────────
    await expect(page.getByRole("row", { name: new RegExp(materialName) })).toContainText("25");

    // ── The voucher is on Phân bổ vật tư ────────────────────────────────────
    await page.goto("/materials/allocation");
    const voucher = page.getByRole("row", { name: new RegExp(materialName) });
    await expect(voucher).toBeVisible();
    // The name is the "Vật tư" column's job; this column is the number alone,
    // with the full "name: qty" kept on the title for a voucher of several.
    await expect(voucher.getByRole("cell", { name: "15", exact: true })).toBeVisible();
    await expect(voucher.locator('[title="' + materialName + ': 15"]')).toBeAttached();
    await expect(voucher).toContainText(departmentName);
    // PB + the date + a counter that restarts each day.
    await expect(voucher).toContainText(/PB\d{8}\d{4}/);

    // ── And on the receiving department ─────────────────────────────────────
    await page.goto("/materials/department");
    await page.getByRole("button", { name: departmentName }).click();

    const issued = page.getByRole("row", { name: new RegExp(materialName) });
    await expect(issued).toBeVisible();
    await expect(issued).toContainText("15");
    // No stock-take has come back, so it reads as unchecked.
    await expect(issued).toContainText("Chưa kiểm");

    // It survives a reload — the voucher reached PostgreSQL.
    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(materialName) })).toBeVisible();
  });

  test("every search asks the server, not the browser", async ({ page }) => {
    /** Fails unless typing into `fill` puts the term on a real request. */
    const expectsQuery = async (
      endpoint: string,
      typeIt: () => Promise<void>,
      term: string,
    ) => {
      const [request] = await Promise.all([
        page.waitForRequest(
          (req) =>
            req.url().includes(endpoint) &&
            (new URL(req.url()).searchParams.get("Filter") ??
              new URL(req.url()).searchParams.get("filter") ??
              "").includes(term),
          { timeout: 15_000 },
        ),
        typeIt(),
      ]);
      expect(request.method()).toBe("GET");
    };

    // ── Phân bổ vật tư: the voucher search ─────────────────────────────────
    await page.goto("/materials/allocation");
    await assertRealApiTraffic(page, "/api/v1/app/material-allocations");

    await expectsQuery(
      "/api/v1/app/material-allocations",
      () => page.getByPlaceholder("Tìm phiếu phân bổ...").fill("ZZKHONGCO"),
      "ZZKHONGCO",
    );
    await expect(page.getByText("Chưa có phiếu phân bổ")).toBeVisible();

    // ── Phòng ban: the panel, and the materials inside one ─────────────────
    await page.goto("/materials/department");
    await assertRealApiTraffic(page, "/api/v1/app/departments");

    await expectsQuery(
      "/api/v1/app/departments",
      () => page.getByPlaceholder("Tìm phòng ban...").fill("ZZKHONGCO"),
      "ZZKHONGCO",
    );
    await expect(page.getByText("Không tìm thấy phòng ban phù hợp")).toBeVisible();

    await page.getByPlaceholder("Tìm phòng ban...").fill("");
    await page.getByRole("button", { name: "Phòng khám 1" }).click();
    await expect(page.locator(".ant-table-tbody tr.ant-table-row").first()).toBeVisible();

    await expectsQuery(
      "/api/v1/app/material-allocations",
      () => page.getByPlaceholder("Tìm vật tư...").fill("ZZKHONGCO"),
      "ZZKHONGCO",
    );

    // ── Vật tư phòng khám: the group panel and the material list ───────────
    await page.goto("/materials/clinic");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    await expectsQuery(
      "/api/v1/app/taxonomies",
      () => page.getByPlaceholder("Tìm nhóm vật tư...").fill("ZZKHONGCO"),
      "ZZKHONGCO",
    );

    await page.getByPlaceholder("Tìm nhóm vật tư...").fill("");
    await expectsQuery(
      "/api/v1/app/inventory-items",
      () => page.getByPlaceholder("Tìm kiếm").fill("ZZKHONGCO"),
      "ZZKHONGCO",
    );
  });

  test("Phân bổ vật tư scrolls inside its table, not off the card", async ({ page }) => {
    await page.goto("/materials/allocation");
    await assertRealApiTraffic(page, "/api/v1/app/material-allocations");

    await expect(page.locator(".ant-table-tbody tr.ant-table-row").first()).toBeVisible();

    // This tab has no side panel, so it used to take its height from its own
    // content: 1406px of table inside a 726px frame, on a page that clips.
    // Everything past the fold was unreachable — no scrollbar, no way down.
    const fits = await page.evaluate(() => {
      const plain = document.querySelector(".bd-materials-plain");
      const parent = plain?.parentElement;
      if (!plain || !parent) return null;
      return {
        plain: Math.round(plain.getBoundingClientRect().height),
        parent: Math.round(parent.getBoundingClientRect().height),
      };
    });
    expect(fits).not.toBeNull();
    expect(fits!.plain).toBeLessThanOrEqual(fits!.parent + 1);

    // The rows scroll within the table, and the last one can be reached.
    const reached = await page.evaluate(async () => {
      const scroller = document.querySelector(".ant-table-content, .ant-table-body");
      if (!scroller) return null;
      scroller.scrollTop = scroller.scrollHeight;
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

      const rows = document.querySelectorAll(".ant-table-tbody tr.ant-table-row");
      const last = rows[rows.length - 1]?.getBoundingClientRect();
      const pager = document.querySelector(".ant-pagination")?.getBoundingClientRect();
      return {
        scrollable: scroller.scrollHeight > scroller.clientHeight,
        lastRowInView: !!last && last.bottom <= window.innerHeight,
        pagerInView: !!pager && pager.bottom <= window.innerHeight,
      };
    });
    expect(reached).toEqual({ scrollable: true, lastRowInView: true, pagerInView: true });
  });

  test("Phân bổ vật tư lists real vouchers with no group panel", async ({ page }) => {
    await page.goto("/materials/allocation");
    await assertRealApiTraffic(page, "/api/v1/app/material-allocations");

    // The reference gives this section the full width — no panel beside it.
    await expect(page.getByPlaceholder("Tìm nhóm vật tư...")).toBeHidden();
    await expect(page.getByPlaceholder("Tìm phiếu phân bổ...")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Mã phân bổ" })).toBeVisible();
  });
});
