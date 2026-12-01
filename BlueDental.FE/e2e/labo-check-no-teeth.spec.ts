import { expect, test, type Page } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { BRANCH_ONE, check, Conclusion, LABO_ORDERS, LaboStatus, receive, ToothResult } from "./fixtures/laboApi";
import { fullSlip, newPatient, readBack, save, slipCatalog, slipNo, type SlipOrderView } from "./fixtures/laboSlipApi";
import { day } from "./fixtures/laboSlipUi";

/**
 * R-1357 (BA 2026-12-01): Nhận hàng & kiểm tra of a Phiếu Labo with no tooth.
 * No tooth rows, no C.; the Yêu cầu sits under the head of B.; «Trả hàng»
 * (behind a confirm) and «Xác nhận đạt» are live once the check is open, and
 * every delivery is logged. Real login, real API, real database, no interception.
 */

const ERR = { toothNotOnOrder: "BlueDental:Labo:0020", needsDefect: "BlueDental:Labo:0021", redelivery: "BlueDental:Labo:0024" };

async function noToothSlip(page: Page, tag: string, request: string): Promise<SlipOrderView> {
  const c = await slipCatalog(page);
  const patientId = await newPatient(page, tag);
  const made = await save(page, fullSlip(c, patientId, slipNo(tag), { teeth: [], notes: `<p>${request}</p>` }));
  expect(made.status, made.text).toBe(200);
  expect(made.body.status).toBe(LaboStatus.Sent);
  expect(made.body.teeth).toEqual([]);
  return made.body as SlipOrderView;
}

const isoDay = (days: number) => {
  const at = new Date();
  at.setHours(0, 0, 0, 0);
  at.setDate(at.getDate() + days);
  return at.toISOString();
};

test.describe("Labo check of a slip with no tooth (R-1357)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("API: Trả hàng logs the round with no due stamp, the slip comes back as lần 2 and Xác nhận đạt completes it", async ({
    page,
  }) => {
    const order = await noToothSlip(page, "nt-api", `Khít bờ e2e ${runId()}`);
    const received = await receive(page, order.id, 1);
    expect(received.status, received.text).toBe(200);
    expect(received.body.status).toBe(LaboStatus.AwaitingCheck);

    await test.step("what a slip with no tooth refuses", async () => {
      const defective = await check(page, order.id, { teeth: [], conclusion: Conclusion.ReturnDefective });
      expect(defective.status).not.toBe(200);
      expect(defective.body.error?.code).toBe(ERR.needsDefect);
      const tooth = await check(page, order.id, {
        teeth: [{ toothNumber: 11, result: ToothResult.Passed }],
        conclusion: Conclusion.Pass,
      });
      expect(tooth.body.error?.code).toBe(ERR.toothNotOnOrder);
      const early = await check(page, order.id, {
        teeth: [],
        conclusion: Conclusion.ReturnAll,
        returnedAt: isoDay(2),
        redeliveryDueAt: isoDay(1),
      });
      expect(early.body.error?.code).toBe(ERR.redelivery);
      expect((await readBack(page, order.id)).status).toBe(LaboStatus.AwaitingCheck);
    });

    await test.step("Trả hàng with no date: Returned, round 1 logged, no Hẹn giao lại so never Trễ", async () => {
      const back = await check(page, order.id, { teeth: [], conclusion: Conclusion.ReturnAll });
      expect(back.status, back.text).toBe(200);
      const saved = await readBack(page, order.id);
      expect(saved.status).toBe(LaboStatus.Returned);
      expect(saved.dueAt).toBeNull();
      expect(saved.returnCount).toBe(1);
      expect(saved.rounds).toHaveLength(1);
      expect(saved.rounds[0].outcome).toBe(2);
      expect(saved.rounds[0].returnedAt).not.toBeNull();
      expect(saved.rounds[0].redeliveryDueAt).toBeNull();
      expect(saved.rounds[0].toothResults).toEqual([]);
    });

    await test.step("received again as lần 2, then Xác nhận đạt", async () => {
      const again = await receive(page, order.id, 1);
      expect(again.status, again.text).toBe(200);
      expect(again.body.rounds).toHaveLength(2);
      const passed = await check(page, order.id, { teeth: [], conclusion: Conclusion.Pass });
      expect(passed.status, passed.text).toBe(200);
      const saved = await readBack(page, order.id);
      expect(saved.status).toBe(LaboStatus.Completed);
      expect(saved.rounds.map((round) => round.outcome)).toEqual([2, 1]);
    });
  });

  test("API: Trả hàng with both dates keeps them and moves the due stamp", async ({ page }) => {
    const order = await noToothSlip(page, "nt-dates", `Sai màu e2e ${runId()}`);
    expect((await receive(page, order.id, 1)).status).toBe(200);
    const back = await check(page, order.id, {
      teeth: [],
      conclusion: Conclusion.ReturnAll,
      returnedAt: isoDay(0),
      redeliveryDueAt: isoDay(3),
    });
    expect(back.status, back.text).toBe(200);
    const saved = await readBack(page, order.id);
    expect(saved.status).toBe(LaboStatus.Returned);
    expect(new Date(saved.dueAt ?? "").toISOString()).toBe(isoDay(3));
    expect(new Date(saved.rounds[0].redeliveryDueAt ?? "").toISOString()).toBe(isoDay(3));
  });

  test("UI: Yêu cầu inside B., no tooth rows and no C., Trả hàng behind a confirm, then Xác nhận đạt on lần 2", async ({
    page,
  }) => {
    const request = `Kiểm tra độ khít e2e ${runId()}`;
    const order = await noToothSlip(page, "nt-ui", request);
    const dialog = page.getByRole("dialog").filter({ has: page.locator(".pd-labo-steps") });
    const openCheck = async () => {
      await page.goto(`/patient/${order.patientId}?branchId=${BRANCH_ONE}&tab=labo`);
      await assertRealApiTraffic(page, LABO_ORDERS);
      await page.locator("tbody tr.ant-table-row").first().getByRole("button", { name: "Kiểm tra Labo" }).click();
      await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Nhận hàng & kiểm tra");
    };
    const note = dialog.getByRole("note", { name: "Yêu cầu" });
    const sectionB = dialog.locator(".pd-labo-check-section").filter({ hasText: "Kiểm tra & kết luận từng răng" });

    await test.step("before «Kiểm tra Labo»: the start card speaks of the slip, Yêu cầu under B.", async () => {
      await openCheck();
      const start = dialog.locator(".pd-labo-start-card");
      await expect(start).toContainText("Chưa bắt đầu kiểm tra · phiếu không chọn răng");
      await expect(start).not.toContainText("0 răng");
      await expect(sectionB.getByRole("note", { name: "Yêu cầu" })).toContainText(request);
      await expect(dialog.locator(".pd-labo-check-tally")).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: /(Trả hàng|Xác nhận đạt)$/ })).toHaveCount(0);
      await start.getByRole("button", { name: "Kiểm tra Labo" }).click();
      await expect(dialog.locator(".pd-labo-workflow-head")).toContainText("Chờ kiểm tra");
    });

    await test.step("open: no tooth, no Đạt tất cả, no C., both buttons live", async () => {
      await expect(sectionB.getByRole("note", { name: "Yêu cầu" })).toContainText(request);
      await expect(note).toHaveCount(1);
      await expect(dialog.locator(".pd-labo-tooth-row")).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Đạt tất cả" })).toHaveCount(0);
      await expect(dialog.locator(".pd-labo-check-tally")).toHaveCount(0);
      await expect(dialog.locator(".pd-labo-conclusion")).toHaveCount(0);
      await expect(dialog.locator(".pd-labo-footer-hint")).toHaveText("Kiểm tra hàng theo Yêu cầu rồi xác nhận đạt hoặc trả hàng");
      await expect(dialog.getByRole("button", { name: /Trả hàng$/ })).toBeEnabled();
      await expect(dialog.getByRole("button", { name: /Xác nhận đạt$/ })).toBeEnabled();
    });

    await test.step("Trả hàng asks first; Không keeps the slip waiting", async () => {
      await dialog.getByRole("button", { name: /Trả hàng$/ }).click();
      const confirm = page.getByRole("dialog").filter({ hasText: "Trả hàng cho Labo?" });
      await expect(confirm).toBeVisible();
      await confirm.getByRole("button", { name: /Không$/ }).click();
      await expect(confirm).toBeHidden();
      expect((await readBack(page, order.id)).status).toBe(LaboStatus.AwaitingCheck);

      await dialog.getByRole("button", { name: /Trả hàng$/ }).click();
      await confirm.getByRole("button", { name: /Trả hàng$/ }).click();
      await expect(page.getByText("Đã trả hàng cho Labo").first()).toBeVisible();
      const saved = await readBack(page, order.id);
      expect(saved.status).toBe(LaboStatus.Returned);
      expect(saved.dueAt).toBeNull();
      expect(saved.rounds.map((round) => round.outcome)).toEqual([2]);
    });

    await test.step("after a reload the history logs lần 1 as Trả hàng", async () => {
      await openCheck();
      const history = dialog.locator(".pd-labo-history");
      await expect(history.getByRole("heading", { name: "Lịch sử nhận hàng & trả hàng", exact: true })).toBeVisible();
      await expect(history).toContainText("1 lần nhận · 1 lần trả");
      const round1 = history.locator(".pd-labo-history-round").filter({ hasText: "Lần 1" });
      await expect(round1.locator(".pd-labo-history-sub")).toHaveText("Trả hàng");
      await expect(round1).toContainText(`Trả Labo ${day(0)}`);
    });

    await test.step("lần 2: Xác nhận đạt completes the slip", async () => {
      await dialog.locator(".pd-labo-start-card").getByRole("button", { name: "Kiểm tra Labo" }).click();
      await expect(dialog.locator(".pd-labo-workflow-head")).toContainText("Chờ kiểm tra");
      await dialog.getByRole("button", { name: /Xác nhận đạt$/ }).click();
      await expect.poll(async () => (await readBack(page, order.id)).status).toBe(LaboStatus.Completed);
      await page.goto(`/patient/${order.patientId}?branchId=${BRANCH_ONE}&tab=labo`);
      await assertRealApiTraffic(page, LABO_ORDERS);
      await page.locator("tbody tr.ant-table-row").first().getByRole("button", { name: "Xem chi tiết" }).click();
      await dialog.locator(".pd-labo-steps [role=tab]").filter({ hasText: "Nhận hàng & kiểm tra" }).click();
      const history = dialog.locator(".pd-labo-history");
      await expect(history.locator(".pd-labo-history-round").first()).toContainText("Lần 2");
      await expect(history.locator(".pd-labo-history-round").first().locator(".pd-labo-history-sub")).toHaveText("Đạt");
      await expect(history.locator(".pd-labo-history-round").first()).toContainText(`Xác nhận đạt ${day(0)}`);
      await expect(dialog.getByRole("note", { name: "Yêu cầu" })).toContainText(request);
      await expect(dialog.locator(".pd-labo-footer-hint")).toHaveText("Hàng đã đạt");
    });
  });
});
