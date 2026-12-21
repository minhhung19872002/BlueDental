import { expect, test, type Locator, type Page } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { purgeRunGroups } from "./fixtures/cleanup";

const BRANCH_ONE = "11111111-1111-1111-1111-111111111111";
const SCROLL_GROUP_PREFIX = "NHOM CUON";
const SCROLL_ROWS = 15;

/** Calls the real API from inside the logged-in page, anti-forgery token included. */
async function postJson<T>(page: Page, url: string, body: unknown): Promise<T> {
  const reply = await page.evaluate(
    async ({ url, body, branch }) => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.substring("XSRF-TOKEN=".length);
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Clinic-Branch-Id": branch,
          ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
        },
        body: JSON.stringify(body),
      });
      return { status: res.status, text: await res.text() };
    },
    { url, body, branch: BRANCH_ONE },
  );
  expect(reply.status, `POST ${url}: ${reply.text}`).toBe(200);
  return JSON.parse(reply.text) as T;
}

/**
 * Opens a medicine group of its own holding enough rows to outgrow a short
 * window. The scroll tests used to lean on whichever group came first, and
 * whether that one overflowed depended on what other runs had left in the
 * shared database and on the row height — compact rows (R-999) let a
 * one-row leftover group fit where the taller ones had not.
 */
async function openTallMedicineGroup(page: Page): Promise<void> {
  await page.goto("/taxonomy/medicine");
  await expect(page.locator(".bd-cat-card")).toBeVisible();
  const name = `${SCROLL_GROUP_PREFIX} ${runId()}`;
  const group = await postJson<{ id: string }>(page, "/api/v1/app/taxonomies", {
    clinicBranchId: BRANCH_ONE,
    group: "medication_type",
    name,
  });
  for (let i = 1; i <= SCROLL_ROWS; i += 1) {
    await postJson(page, "/api/v1/app/catalog-entries", {
      taxonomyId: group.id,
      name: `THUOC CUON ${i}`,
      price: 10000,
      sortOrder: i,
    });
  }
  await page.getByLabel("Tìm nhóm...").fill(name);
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator("tbody tr.ant-table-row")).toHaveCount(SCROLL_ROWS);
}

/** Shortens the window until the rows no longer all fit, so there is something to scroll. */
async function squeezeUntilRowsOverflow(page: Page, scroller: Locator): Promise<void> {
  await page.setViewportSize({ width: 1400, height: 520 });
  await expect
    .poll(async () => scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 2))
    .toBe(true);
}

// The groups this file creates carry a run id; leave none behind in the shared DB.
test.afterAll(async ({ browser }) => {
  await purgeRunGroups(browser, "care_service", ["NHÓM SORT", "NHÓM E2E", "NHÓM KEO"]);
  await purgeRunGroups(browser, "medication_type", [SCROLL_GROUP_PREFIX]);
});

/**
 * Feature: Danh mục (taxonomy + catalog entries).
 *
 * Real stack only: real login, real ASP.NET Core API, real PostgreSQL. No
 * page.route(), no fulfilled responses.
 *
 * The three sub-routes the reference draws as one flat table live in
 * taxonomy-flat.spec.ts.
 */
test.describe("Danh mục", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("creates a group and a priced service that survive a reload", async ({ page }) => {
    const id = runId();
    const groupName = `NHÓM E2E ${id}`;
    const serviceName = `Dịch vụ E2E ${id}`;

    await page.goto("/taxonomy/service");
    await assertRealApiTraffic(page, "/api/v1/app/taxonomies");

    // ── Group ──────────────────────────────────────────────────────────────
    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();

    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();

    // Creating a group selects it, so the table below is that group's own list.
    await expect(page.getByRole("heading", { name: groupName })).toBeVisible();

    // ── Entry ──────────────────────────────────────────────────────────────
    await page.getByRole("button", { name: /Thêm dịch vụ/ }).click();

    const entryDialog = page.getByRole("dialog");
    await entryDialog.getByRole("textbox", { name: /^Dịch vụ/ }).fill(serviceName);
    // The reference dropped the "Mã dịch vụ" box; the server issues the code.
    await entryDialog.getByLabel(/^Giá$/).fill("180000");
    await entryDialog.getByRole("button", { name: /Lưu$/ }).click();

    const row = page.getByRole("row", { name: new RegExp(serviceName) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("180.000 đ");
    await expect(row).toContainText(groupName);

    // ── Persistence ────────────────────────────────────────────────────────
    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(serviceName) })).toBeVisible();
  });

  test("gives every catalog its own URL", async ({ page }) => {
    await page.goto("/taxonomy/service");

    await page.getByRole("link", { name: "Loại thuốc" }).click();

    await expect(page).toHaveURL(/\/taxonomy\/medicine/);
    await assertRealApiTraffic(page, "group=medication_type");
    await expect(page.getByRole("link", { name: "Loại thuốc" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("columnheader", { name: "Tên loại thuốc" })).toBeVisible();
  });

  test("drops the price column on catalogs that have no price", async ({ page }) => {
    await page.goto("/taxonomy/diagnosis");

    await expect(page.getByRole("columnheader", { name: "Tên chẩn đoán" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Giá", exact: true })).toHaveCount(0);
  });

  test("pages the entry list on the server", async ({ page }) => {
    await page.goto("/taxonomy/service");
    await assertRealApiTraffic(page, "skipCount=0");

    await expect(page.getByText(/Hiển thị .* bản ghi/)).toBeVisible();
  });

  test("reorders entries from the keyboard and keeps the new order", async ({ page }) => {
    const id = runId();
    const groupName = `NHÓM SORT ${id}`;

    await page.goto("/taxonomy/service");

    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("heading", { name: groupName })).toBeVisible();

    for (const name of [`A ${id}`, `B ${id}`]) {
      await page.getByRole("button", { name: /Thêm dịch vụ/ }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: /^Dịch vụ/ }).fill(name);
      await dialog.getByRole("button", { name: /Lưu$/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();
    }

    // Newest first, so the one added second is on top before anything is moved.
    const names = page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name");
    await expect(names).toHaveText([`B ${id}`, `A ${id}`]);

    // The grip is a real control: focus it and move the row with the keyboard.
    await page.locator("tbody tr.ant-table-row").nth(1).locator("td:first-child button").focus();
    await page.keyboard.press("ArrowUp");
    await expect(names).toHaveText([`A ${id}`, `B ${id}`]);

    // The order came from the server, not from local state — and the selected
    // group survives the reload because it lives in the URL.
    await page.reload();
    await expect(page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name")).toHaveText([`A ${id}`, `B ${id}`]);
  });

  test("a deleted service leaves the table, and its group still reorders (bug: Không tìm thấy mục danh mục)", async ({ page }) => {
    // BA 2026-12-21: a deleted service is hidden from the screen, with no way
    // back from it. Before, it stayed struck through, and the order sent back
    // named it — the server missed it and refused every move on that page with
    // Catalogs:0013.
    const id = runId();
    const groupName = `NHÓM SORT XOA ${id}`;

    await page.goto("/taxonomy/service");
    await expect(page.locator(".bd-cat-card")).toBeVisible();
    const group = await postJson<{ id: string }>(page, "/api/v1/app/taxonomies", {
      clinicBranchId: BRANCH_ONE,
      group: "care_service",
      name: groupName,
    });
    const created: { id: string }[] = [];
    for (const [index, name] of [`C1 ${id}`, `C2 ${id}`, `C3 ${id}`].entries()) {
      created.push(
        await postJson<{ id: string }>(page, "/api/v1/app/catalog-entries", {
          taxonomyId: group.id,
          name,
          price: 10000,
          sortOrder: index,
        }),
      );
    }

    const removed = await page.evaluate(
      async ({ url, branch }) => {
        const xsrf = document.cookie
          .split("; ")
          .find((c) => c.startsWith("XSRF-TOKEN="))
          ?.substring("XSRF-TOKEN=".length);
        const res = await fetch(url, {
          method: "DELETE",
          credentials: "include",
          headers: {
            "X-Clinic-Branch-Id": branch,
            ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
          },
        });
        return res.status;
      },
      { url: `/api/v1/app/catalog-entries/${created[1].id}`, branch: BRANCH_ONE },
    );
    expect(removed).toBeLessThan(300);

    await page.getByLabel("Tìm nhóm...").fill(groupName);
    await page.getByRole("button", { name: groupName, exact: true }).click();

    const names = page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name");
    await expect(names).toHaveText([`C1 ${id}`, `C3 ${id}`]);
    await expect(page.locator("tbody .bd-cat-name--deleted")).toHaveCount(0);
    // The counts over the table agree with it.
    await expect(page.locator(".bd-cat-count")).toHaveText("2 bản ghi");
    await expect(page.getByText("Tất cả (2)")).toBeVisible();

    const [saved] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/app/catalog-entries/reorder") &&
          res.request().method() === "POST",
      ),
      (async () => {
        await page.locator("tbody tr.ant-table-row").nth(1).locator("td:first-child button").focus();
        await page.keyboard.press("ArrowUp");
      })(),
    ]);
    expect(saved.ok(), await saved.text()).toBe(true);
    await expect(page.getByText("Không tìm thấy mục danh mục.")).toHaveCount(0);

    await page.reload();
    await expect(names).toHaveText([`C3 ${id}`, `C1 ${id}`]);

    // A page opened before the delete still carries the row; its order is
    // taken too, rather than refused.
    const stale = await page.evaluate(
      async ({ url, branch, body }) => {
        const xsrf = document.cookie
          .split("; ")
          .find((c) => c.startsWith("XSRF-TOKEN="))
          ?.substring("XSRF-TOKEN=".length);
        const res = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Clinic-Branch-Id": branch,
            ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
          },
          body: JSON.stringify(body),
        });
        return { status: res.status, text: await res.text() };
      },
      {
        url: "/api/v1/app/catalog-entries/reorder",
        branch: BRANCH_ONE,
        body: {
          clinicBranchId: BRANCH_ONE,
          group: "care_service",
          taxonomyId: group.id,
          items: [
            { id: created[0].id, order: 0 },
            { id: created[1].id, order: 1 },
            { id: created[2].id, order: 2 },
          ],
        },
      },
    );
    expect(stale.status, stale.text).toBeLessThan(300);
    await page.reload();
    await expect(names).toHaveText([`C1 ${id}`, `C3 ${id}`]);
  });

  test("a deleted entry no longer holds its name: a new one may take it", async ({ page }) => {
    // Hidden with no way back, a deleted row must not refuse its own name.
    const id = runId();
    await page.goto("/taxonomy/service");
    await expect(page.locator(".bd-cat-card")).toBeVisible();
    const group = await postJson<{ id: string }>(page, "/api/v1/app/taxonomies", {
      clinicBranchId: BRANCH_ONE,
      group: "care_service",
      name: `NHÓM TEN XOA ${id}`,
    });
    const name = `Trùng tên ${id}`;
    const first = await postJson<{ id: string }>(page, "/api/v1/app/catalog-entries", {
      taxonomyId: group.id,
      name,
      price: 10000,
    });

    const send = (method: string, url: string, body?: unknown) =>
      page.evaluate(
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
              "Accept-Language": "vi",
              "X-Clinic-Branch-Id": branch,
              ...(xsrf ? { RequestVerificationToken: decodeURIComponent(xsrf) } : {}),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
          });
          return { status: res.status, text: await res.text() };
        },
        { method, url, body, branch: BRANCH_ONE },
      );

    // Still live: the name is taken.
    const twin = await send("POST", "/api/v1/app/catalog-entries", { taxonomyId: group.id, name, price: 10000 });
    expect(twin.status, twin.text).toBeGreaterThanOrEqual(400);

    expect((await send("DELETE", `/api/v1/app/catalog-entries/${first.id}`)).status).toBeLessThan(300);
    const again = await send("POST", "/api/v1/app/catalog-entries", { taxonomyId: group.id, name, price: 20000 });
    expect(again.status, again.text).toBe(200);

    // Bringing the old one back over the live one is refused, not doubled.
    const restore = await send("PUT", `/api/v1/app/catalog-entries/${first.id}`, {
      taxonomyId: group.id, name, price: 10000, sortOrder: 0, isActive: true, isDeleted: false,
    });
    expect(restore.status, restore.text).toBeGreaterThanOrEqual(400);

    await page.goto(`/taxonomy/service?group=${group.id}`);
    await expect(page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name")).toHaveText([name]);
    await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("20.000");
  });

  test("drags a table row, and saves the whole order in one call", async ({ page }) => {
    const id = runId();
    const groupName = `NHÓM KEO ${id}`;

    await page.goto("/taxonomy/service");

    await page.getByRole("button", { name: "Thêm nhóm phân loại" }).click();
    const groupDialog = page.getByRole("dialog");
    await groupDialog.getByLabel(/Tên phân loại/).fill(groupName);
    await groupDialog.getByRole("button", { name: /Lưu$/ }).click();
    await expect(page.getByRole("heading", { name: groupName })).toBeVisible();

    for (const name of [`ROW A ${id}`, `ROW B ${id}`]) {
      await page.getByRole("button", { name: /Thêm dịch vụ/ }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: /^Dịch vụ/ }).fill(name);
      await dialog.getByRole("button", { name: /Lưu$/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();
    }

    // Newest first, so ROW B leads until something is dragged.
    const names = page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name");
    await expect(names).toHaveText([`ROW B ${id}`, `ROW A ${id}`]);

    const firstRow = page.locator("tbody tr.ant-table-row").first();
    const secondRow = page.locator("tbody tr.ant-table-row").nth(1);
    const grip = firstRow.locator("td:first-child button");
    const gripBox = (await grip.boundingBox())!;
    const targetBox = (await secondRow.boundingBox())!;

    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
    await page.mouse.down();

    // Sideways as well as down: the lifted row follows the pointer on both
    // axes rather than being locked to the column.
    await page.mouse.move(gripBox.x + 90, targetBox.y + targetBox.height / 2, { steps: 12 });

    // The lifted row is the one being dragged, which by now has swapped into
    // the second slot — find it by its name, not by position.
    const draggedRow = page.locator("tbody tr.ant-table-row").filter({ hasText: `ROW B ${id}` });
    const lifted = await draggedRow.evaluate((row) => getComputedStyle(row).transform);
    expect(lifted).not.toBe("none");
    // matrix(a, b, c, d, translateX, translateY). The horizontal offset is the
    // interesting one: nothing but the pointer could have produced it, so the
    // row is not locked to its column. The vertical offset stays small on
    // purpose — the row has already been moved into the slot under the pointer.
    const [translateX] = lifted
      .replace(/^matrix\(|\)$/g, "")
      .split(",")
      .slice(4)
      .map((value) => Math.abs(Number(value.trim())));
    expect(translateX).toBeGreaterThan(40);

    // Rows swapped on the way, before the pointer was released.
    await expect(names).toHaveText([`ROW A ${id}`, `ROW B ${id}`]);

    // Record the table on every animation frame across the drop: the saved
    // order must never flash back, and the refetch that follows must not throw
    // a loading overlay over rows that are already correct.
    await page.evaluate(() => {
      const w = window as unknown as { __frames: string[] };
      w.__frames = [];
      const tick = () => {
        const first = document.querySelector("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name");
        const spinner = document
          .querySelector("tbody")
          ?.closest("div")
          ?.querySelector(".animate-spin");
        w.__frames.push((first?.textContent ?? "").trim() + (spinner ? " +overlay" : ""));
        if (w.__frames.length < 120) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    const [saved] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/app/catalog-entries/reorder") &&
          res.request().method() === "POST",
        { timeout: 15_000 },
      ),
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/app/catalog-entries?") && res.request().method() === "GET",
        { timeout: 15_000 },
      ),
      page.mouse.up(),
    ]);
    expect(saved.ok()).toBeTruthy();

    const payload = saved.request().postDataJSON() as {
      taxonomyId: string;
      items: { id: string; order: number }[];
    };
    expect(payload.taxonomyId).toBeTruthy();
    expect(payload.items).toHaveLength(2);
    expect(payload.items.map((item) => item.order)).toEqual([0, 1]);

    await page.waitForTimeout(1500);
    const frames = await page.evaluate(
      () => (window as unknown as { __frames: string[] }).__frames,
    );
    const seen = [...new Set(frames.filter((row) => row.length > 0))];
    expect(seen, `the table changed mid-drop: ${seen.join(" → ")}`).toEqual([`ROW A ${id}`]);

    await page.reload();
    await expect(page.locator("tbody tr.ant-table-row td:nth-child(2) p.bd-cat-name")).toHaveText([
      `ROW A ${id}`,
      `ROW B ${id}`,
    ]);
  });

  test("the entry list scrolls inside its table, not off the card", async ({ page }) => {
    await openTallMedicineGroup(page);

    const body = page.locator(".bd-cat-card .ant-table-content");
    const header = page.locator(".bd-cat-card thead th").first();

    // The scroller antd pinned shut inline is open again, and the header is
    // sticky so the column names survive scrolling.
    expect(await body.evaluate((el) => getComputedStyle(el).overflowY)).toBe("auto");
    expect(await header.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

    // Squeeze the window until the rows cannot all fit, then reach the last.
    await squeezeUntilRowsOverflow(page, body);

    await body.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(page.locator("tbody tr.ant-table-row").last()).toBeInViewport();
    await expect(page.locator(".ant-pagination").first()).toBeInViewport();
  });

  test("the table's scrollbar is the app's own, not Ant Design's", async ({ page }) => {
    await openTallMedicineGroup(page);
    const body = page.locator(".bd-cat-card .ant-table-content");

    // Naming `scrollbar-color` is what makes a browser draw its own bar and
    // ignore the app's ::-webkit-scrollbar, which is how the table ended up
    // with a wider bar than every other scroller.
    expect(await body.evaluate((el) => getComputedStyle(el).scrollbarColor)).toBe("auto");

    // The width itself is deliberately not asserted: headless Chromium draws
    // overlay scrollbars that occupy no layout space, so the gutter reads 0
    // here whatever the styling says. Measured in a real browser it is 10px,
    // matching every other scroller; Ant Design's own was 15px.
    await squeezeUntilRowsOverflow(page, body);
  });

  test("a phone-width window scrolls the page and keeps the table usable", async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 780 });
    await page.goto("/taxonomy/service");
    await expect(page.locator("tbody tr.ant-table-row").first()).toBeVisible();

    // Since the shell rework `.app-content` is the scroller, not the document.
    const content = page.locator("main.app-content");
    expect(await content.evaluate((el) => el.scrollHeight > el.clientHeight + 2)).toBe(true);

    const card = (await page.locator(".bd-cat-card").boundingBox())!;
    expect(card.height).toBeGreaterThan(180);
  });

  test("the group drawer fills its height on a narrow window", async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 780 });
    await page.goto("/taxonomy/diagnosis");

    await page.locator(".bd-cat-header--bar").getByRole("button", { name: "Chọn nhóm" }).click();

    const drawer = page.locator(".bd-group-drawer");
    await expect(drawer).toBeVisible();

    // The panel takes the whole drawer; a cap meant for the stacked layout used
    // to stop its list a third of the way down.
    const filled = await drawer.evaluate((el) => {
      const body = el.querySelector(".ant-drawer-body")!;
      const panel = el.querySelector(".bd-group-panel")!;
      return {
        fills: Math.abs(panel.clientHeight - body.clientHeight) < 4,
        capped: getComputedStyle(panel).maxHeight,
      };
    });
    expect(filled.fills).toBe(true);
    expect(filled.capped).toBe("none");
  });
});
