import { expect, test, type Locator, type Page } from "@playwright/test";
import { assertRealApiTraffic, login, runId } from "./fixtures/auth";
import { sqlScalar } from "./fixtures/chatApi";
import {
  activateWarranty,
  BRANCH_ONE,
  call,
  check,
  clinicToday,
  Conclusion,
  freshSlip,
  LABO_ORDERS,
  LaboStatus,
  passAll,
  PLANS,
  receive,
  serviceLine,
  STAGES,
  type ApiResult,
  type LaboLine,
  type Paged,
  type SpecService,
} from "./fixtures/laboApi";
import {
  fullSlip,
  nextSlipNo,
  readBack,
  save,
  shownSlipNo,
  slipCatalog,
  slipNo,
  type SlipOrderView,
} from "./fixtures/laboSlipApi";
import { openStageDialog } from "./fixtures/stageDialog";
import { completeLine, doctorId, postStage, WarrantyKind, type StageView } from "./fixtures/warrantyApi";

/**
 * R-1358 (BA 2026-12-01): Bảo hành of a Phiếu Labo with no tooth. One card,
 * "Bảo hành Labo", covers the whole slip: activated once from the day it was
 * found Đạt, listed and expiring like a tooth's card, shown wherever tooth
 * cards are ("Toàn bộ phiếu"), and — on a slip made for a service line —
 * picked under Tiếp tục bảo hành for every tooth of that line.
 * Real login, real API, real database; nothing is intercepted. The one SQL
 * write ages this spec's own synthetic card, which no API can back-date.
 */

const ERR = {
  notAvailable: "BlueDental:Labo:0026",
  notWarrantable: "BlueDental:Labo:0027",
  startBeforePass: "BlueDental:Labo:0028",
  monthsInvalid: "BlueDental:Labo:0029",
  laboOrderInvalid: "BlueDental:Treatment:0060",
  teethRequired: "BlueDental:Treatment:0032",
  slipNoTooLong: "BlueDental:Labo:0065",
};
const WHOLE_SLIP = 0;
const StatusFilter = { Completed: 4, InWarranty: 5, WarrantyExpired: 6 } as const;
const Cell = { Pending: 2, Activated: 3 } as const;
const Event = { LaboPassed: 1, LaboActivated: 3 } as const;
const WARRANTY_SERVICE: SpecService = { name: "DV BẢO HÀNH E2E", warrantyDays: 365 };

interface SlipWarranty {
  passedAt: string | null;
  warrantyCardCode: string | null;
  warrantyStartDate: string | null;
  warrantyMonths: number | null;
  warrantyEndDate: string | null;
  manufacturerSerial: string | null;
  warrantyConditions: string | null;
  isWarrantyExpired: boolean;
}
type WarrantedSlip = SlipOrderView & { slipWarranty: SlipWarranty | null };

interface Overview {
  rows: { lineId: string; labo: number; laboCardCount: number; pendingLaboOrderId?: string | null }[];
  cards: { kind: number; code: string; lineId: string; toothNumber: number | null; laboOrderCode: string | null; durationMonths: number }[];
  history: { kind: number; lineId: string; teeth: number[]; cardCodes: string[]; laboOrderCode: string | null }[];
}

/** A Phiếu yêu cầu with no tooth, sent, received and found Đạt — status Hoàn thành. */
async function passedNoToothSlip(page: Page, patientId: string, lineId?: string, number = slipNo("bh-nt")): Promise<WarrantedSlip> {
  const c = await slipCatalog(page);
  const made = await save(
    page,
    fullSlip(c, patientId, number, { teeth: [], notes: `<p>Bảo hành phiếu e2e ${runId()}</p>`, treatmentServiceId: lineId }),
  );
  expect(made.status, made.text).toBe(200);
  expect(made.body.teeth).toEqual([]);
  expect(made.body.treatmentServiceId ?? null).toBe(lineId ?? null);
  expect((await receive(page, made.body.id!, 1)).status).toBe(200);
  const passed = await check(page, made.body.id!, { teeth: [], conclusion: Conclusion.Pass });
  expect(passed.status, passed.text).toBe(200);
  const read = (await readBack(page, made.body.id!)) as WarrantedSlip;
  expect(read.status).toBe(LaboStatus.Completed);
  return read;
}

async function freshLine(page: Page, teeth: number[]): Promise<LaboLine> {
  return serviceLine(page, { service: WARRANTY_SERVICE, teeth, planId: await freshSlip(page, runId()) });
}

/** The card code's day, ddMMyyyy of the clinic day. */
const cardDay = () => clinicToday().split("-").reverse().join("");

const slipCard = (months: number, startDate = clinicToday()) => ({ toothNumber: WHOLE_SLIP, startDate, months });

async function listedIn(page: Page, patientId: string, filter: number): Promise<string[]> {
  const res = await call<Paged<{ id: string }>>(
    page,
    `${LABO_ORDERS}?MaxResultCount=1000&PatientId=${patientId}&StatusFilter=${filter}`,
    { branchId: BRANCH_ONE },
  );
  expect(res.status, res.text).toBe(200);
  return (res.body.items ?? []).map((item) => item.id);
}

async function overview(page: Page, line: LaboLine): Promise<Overview> {
  const res = await call<Overview>(page, `${PLANS}/${line.planId}/warranty-overview`, { branchId: line.branchId });
  expect(res.status, res.text).toBe(200);
  return res.body as Overview;
}

/** Moves this spec's own card into the past: started a year and a half ago for 6 months. */
function ageCard(orderId: string): void {
  sqlScalar(
    `UPDATE bd_labo_orders SET "SlipWarrantyStartDate" = CURRENT_DATE - 540, "SlipWarrantyEndDate" = CURRENT_DATE - 360 WHERE "Id" = '${orderId}'`,
  );
}

function restoreCard(orderId: string, months: number): void {
  sqlScalar(
    `UPDATE bd_labo_orders SET "SlipWarrantyStartDate" = CURRENT_DATE, "SlipWarrantyEndDate" = (CURRENT_DATE + INTERVAL '${months} months')::date WHERE "Id" = '${orderId}'`,
  );
}

function refusedWith(res: ApiResult<unknown>, code: string) {
  expect(res.status, res.text).not.toBe(200);
  expect(res.body.error?.code, res.text).toBe(code);
}

const pickerDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const workflowDialog = (page: Page) => page.getByRole("dialog").filter({ has: page.locator(".pd-labo-steps") });

async function typeDate(field: Locator, value: string) {
  await field.click();
  await field.fill(value);
  await field.press("Enter");
}

test.describe("Bảo hành of a Labo slip with no tooth (R-1358)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("API: one whole-slip card, once, from the pass day; listed as Còn bảo hành then Hết hạn", async ({ page }) => {
    await page.goto("/patient");
    await assertRealApiTraffic(page, "/api/v1/app/patients");
    const line = await freshLine(page, [11]);
    const patientId = line.patientId;
    const c = await slipCatalog(page);

    await test.step("not before the slip passed QC", async () => {
      const sent = await save(
        page,
        fullSlip(c, patientId, slipNo("bh-nt-early"), { teeth: [], treatmentServiceId: line.lineId }),
      );
      expect(sent.status, sent.text).toBe(200);
      refusedWith(await activateWarranty(page, sent.body.id!, [slipCard(12)]), ERR.notAvailable);
      expect(((await readBack(page, sent.body.id!)) as WarrantedSlip).slipWarranty).toBeNull();
    });

    await test.step("a slip made for no service line is numbered on its whole Mã số — no more Labo:0037", async () => {
      // A server-made Mã số keeps its patient code in the card code (BA: the Mã số is "{Mã BN}-{yyyyMMdd}-{xxx}").
      const serverNo = await nextSlipNo(page, patientId);
      const loose = await passedNoToothSlip(page, patientId, undefined, serverNo);
      const done = await activateWarranty(page, loose.id, [slipCard(12)]);
      expect(done.status, done.text).toBe(200);
      const card = ((await readBack(page, loose.id)) as WarrantedSlip).slipWarranty!;
      expect(card.warrantyCardCode).toBe(`BH-${serverNo}-${cardDay()}-01`);
      // The count is the slip's own: another loose slip on the same day starts at 01 again.
      const other = await passedNoToothSlip(page, patientId);
      expect((await activateWarranty(page, other.id, [slipCard(6)])).status).toBe(200);
      const otherCard = ((await readBack(page, other.id)) as WarrantedSlip).slipWarranty!;
      expect(otherCard.warrantyCardCode).toBe(`BH-${other.labSlipNo}-${cardDay()}-01`);
      expect(await listedIn(page, patientId, StatusFilter.InWarranty)).toEqual(expect.arrayContaining([loose.id, other.id]));
    });

    await test.step("two patients whose slips both show the same Mã số get two different card codes", async () => {
      const first = (await freshLine(page, [11])).patientId;
      const second = (await freshLine(page, [11])).patientId;
      const firstNo = await nextSlipNo(page, first);
      const secondNo = await nextSlipNo(page, second);
      expect(shownSlipNo(firstNo)).toBe(shownSlipNo(secondNo));
      const codes: string[] = [];
      for (const [owner, no] of [
        [first, firstNo],
        [second, secondNo],
      ] as const) {
        const slip = await passedNoToothSlip(page, owner, undefined, no);
        expect((await activateWarranty(page, slip.id, [slipCard(12)])).status).toBe(200);
        codes.push(((await readBack(page, slip.id)) as WarrantedSlip).slipWarranty!.warrantyCardCode!);
      }
      expect(codes).toEqual([`BH-${firstNo}-${cardDay()}-01`, `BH-${secondNo}-${cardDay()}-01`]);
      expect(codes[0]).not.toBe(codes[1]);
    });

    await test.step("a slip with teeth and no service line: one number per tooth, counted on across two activations", async () => {
      const made = await save(page, fullSlip(c, patientId, slipNo("bh-t-loose"), { teeth: [11, 21, 22] }));
      expect(made.status, made.text).toBe(200);
      expect((await receive(page, made.body.id!, 1)).status).toBe(200);
      await passAll(page, made.body.id!, [11, 21, 22]);
      const today = clinicToday();
      const first = await activateWarranty(page, made.body.id!, [
        { toothNumber: 11, startDate: today, months: 12 },
        { toothNumber: 21, startDate: today, months: 12 },
      ]);
      expect(first.status, first.text).toBe(200);
      // Tooth 22 later the same day takes the next number of the slip, not 01 again.
      const second = await activateWarranty(page, made.body.id!, [{ toothNumber: 22, startDate: today, months: 12 }]);
      expect(second.status, second.text).toBe(200);
      const codes = (second.body.teeth ?? []).map((tooth) => tooth.warrantyCardCode).sort();
      const no = made.body.labSlipNo;
      expect(codes).toEqual([1, 2, 3].map((n) => `BH-${no}-${cardDay()}-0${n}`));
    });

    await test.step("Mã số sent to the API: up to 34 characters, so the card code fits its 50", async () => {
      const tooLong = slipNo("len").padEnd(35, "x");
      refusedWith(await save(page, fullSlip(c, patientId, tooLong, { teeth: [] })), ERR.slipNoTooLong);
      const longest = slipNo("len").padEnd(34, "x");
      const slip = await passedNoToothSlip(page, patientId, undefined, longest);
      expect(slip.labSlipNo).toBe(longest);
      expect((await activateWarranty(page, slip.id, [slipCard(12)])).status).toBe(200);
      const code = ((await readBack(page, slip.id)) as WarrantedSlip).slipWarranty!.warrantyCardCode!;
      expect(code).toBe(`BH-${longest}-${cardDay()}-01`);
      expect(code.length).toBeLessThanOrEqual(50);
    });

    await test.step("a slip already holding a longer Mã số is still saved as it is, and its card falls back to the Mã phiếu", async () => {
      const notes = `<p>Mã số cũ e2e ${runId()}</p>`;
      const draft = await save(page, fullSlip(c, patientId, slipNo("old"), { teeth: [], notes, submit: false }));
      expect(draft.status, draft.text).toBe(200);
      const id = draft.body.id!;
      // Only old data can hold one: the SQL write stands in for a number saved before the limit.
      const old = slipNo("old").padEnd(45, "o");
      sqlScalar(`UPDATE bd_labo_orders SET "LabSlipNo" = '${old}' WHERE "Id" = '${id}'`);
      // Another number that long is refused; the one the slip already holds is not.
      refusedWith(await save(page, fullSlip(c, patientId, `${old}2`, { teeth: [], notes, submit: false }), id), ERR.slipNoTooLong);
      const sent = await save(page, fullSlip(c, patientId, old, { teeth: [], notes }), id);
      expect(sent.status, sent.text).toBe(200);
      expect(sent.body.labSlipNo).toBe(old);
      expect((await receive(page, id, 1)).status).toBe(200);
      expect((await check(page, id, { teeth: [], conclusion: Conclusion.Pass })).status).toBe(200);
      const done = await activateWarranty(page, id, [slipCard(12)]);
      expect(done.status, done.text).toBe(200);
      const code = ((await readBack(page, id)) as WarrantedSlip).slipWarranty!.warrantyCardCode!;
      expect(code).toBe(`BH-${sent.body.orderCode}-${cardDay()}-01`);
    });

    const order = await passedNoToothSlip(page, patientId, line.lineId);
    const today = clinicToday();

    await test.step("passed: slipWarranty carries the pass day and no card yet", async () => {
      expect(order.slipWarranty).not.toBeNull();
      expect(order.slipWarranty!.passedAt).not.toBeNull();
      expect(order.slipWarranty!.warrantyCardCode).toBeNull();
      expect(order.slipWarranty!.isWarrantyExpired).toBe(false);
      expect(await listedIn(page, patientId, StatusFilter.Completed)).toContain(order.id);
      expect(await listedIn(page, patientId, StatusFilter.InWarranty)).not.toContain(order.id);
    });

    await test.step("what the activation refuses", async () => {
      refusedWith(await activateWarranty(page, order.id, [{ toothNumber: 11, startDate: today, months: 12 }]), ERR.notWarrantable);
      refusedWith(await activateWarranty(page, order.id, [slipCard(12), slipCard(6)]), ERR.notWarrantable);
      refusedWith(await activateWarranty(page, order.id, [slipCard(0)]), ERR.monthsInvalid);
      refusedWith(await activateWarranty(page, order.id, [slipCard(601)]), ERR.monthsInvalid);
      const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      refusedWith(await activateWarranty(page, order.id, [slipCard(12, yesterday)]), ERR.startBeforePass);
      const untouched = (await readBack(page, order.id)) as WarrantedSlip;
      expect(untouched.status).toBe(LaboStatus.Completed);
      expect(untouched.slipWarranty!.warrantyCardCode).toBeNull();
    });

    await test.step("activated: Bảo hành, one card BH-…-01 for 12 months, serial and conditions kept", async () => {
      const done = await activateWarranty(page, order.id, [
        { ...slipCard(12), manufacturerSerial: "  SN-E2E-1358  ", conditions: "Không cắn vật cứng" },
      ]);
      expect(done.status, done.text).toBe(200);
      const read = (await readBack(page, order.id)) as WarrantedSlip;
      expect(read.status).toBe(LaboStatus.Warranty);
      expect(read.teeth).toEqual([]);
      expect(read.isWarrantyExpired).toBe(false);
      const card = read.slipWarranty!;
      expect(card.warrantyCardCode).toMatch(/^BH-.+-01$/);
      expect(card.warrantyStartDate).toBe(today);
      expect(card.warrantyMonths).toBe(12);
      const end = new Date(`${today}T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 12);
      expect(card.warrantyEndDate).toBe(end.toISOString().slice(0, 10));
      expect(card.manufacturerSerial).toBe("SN-E2E-1358");
      expect(card.warrantyConditions).toBe("Không cắn vật cứng");
      expect(card.isWarrantyExpired).toBe(false);
      expect(await listedIn(page, patientId, StatusFilter.InWarranty)).toContain(order.id);
      expect(await listedIn(page, patientId, StatusFilter.WarrantyExpired)).not.toContain(order.id);
      expect(await listedIn(page, patientId, StatusFilter.Completed)).not.toContain(order.id);
    });

    await test.step("a second activation is refused and keeps the first card", async () => {
      const before = ((await readBack(page, order.id)) as WarrantedSlip).slipWarranty!.warrantyCardCode;
      refusedWith(await activateWarranty(page, order.id, [slipCard(6)]), ERR.notWarrantable);
      const after = ((await readBack(page, order.id)) as WarrantedSlip).slipWarranty!;
      expect(after.warrantyCardCode).toBe(before);
      expect(after.warrantyMonths).toBe(12);
    });

    await test.step("the card run out: Hết hạn bảo hành, off Còn bảo hành", async () => {
      ageCard(order.id);
      const read = (await readBack(page, order.id)) as WarrantedSlip;
      expect(read.status).toBe(LaboStatus.Warranty);
      expect(read.isWarrantyExpired).toBe(true);
      expect(read.slipWarranty!.isWarrantyExpired).toBe(true);
      expect(await listedIn(page, patientId, StatusFilter.WarrantyExpired)).toContain(order.id);
      expect(await listedIn(page, patientId, StatusFilter.InWarranty)).not.toContain(order.id);
    });
  });

  test("API: a slip made for a line — overview cell, card and history; Tiếp tục bảo hành covers the whole line", async ({
    page,
  }) => {
    const line = await freshLine(page, [11, 21]);
    const order = await passedNoToothSlip(page, line.patientId, line.lineId);
    expect((await completeLine(page, line)).status).toBe(200);
    const labo = { kind: WarrantyKind.Labo, laboOrderId: order.id };

    await test.step("passed, not activated: Bảo hành Labo waits on the slip; no Labo card to work under", async () => {
      const before = await overview(page, line);
      const row = before.rows.find((one) => one.lineId === line.lineId)!;
      expect(row.labo).toBe(Cell.Pending);
      expect(row.pendingLaboOrderId).toBe(order.id);
      expect(row.laboCardCount).toBe(0);
      const passed = before.history.filter((e) => e.lineId === line.lineId && e.kind === Event.LaboPassed);
      expect(passed.map((e) => [e.laboOrderCode, e.teeth])).toEqual([[order.orderCode, []]]);
      refusedWith(await postStage(page, line, [11], labo), ERR.laboOrderInvalid);
    });

    const activated = await activateWarranty(page, order.id, [slipCard(12)]);
    expect(activated.status, activated.text).toBe(200);
    const code = ((await readBack(page, order.id)) as WarrantedSlip).slipWarranty!.warrantyCardCode!;

    await test.step("activated: one Labo card with no tooth, history Kích hoạt with the slip's code", async () => {
      const after = await overview(page, line);
      const row = after.rows.find((one) => one.lineId === line.lineId)!;
      expect(row.labo).toBe(Cell.Activated);
      expect(row.laboCardCount).toBe(1);
      const cards = after.cards.filter((card) => card.lineId === line.lineId && card.kind === WarrantyKind.Labo);
      expect(cards.map((card) => [card.code, card.toothNumber, card.laboOrderCode, card.durationMonths])).toEqual([
        [code, null, order.orderCode, 12],
      ]);
      const events = after.history.filter((e) => e.lineId === line.lineId && e.kind === Event.LaboActivated);
      expect(events.map((e) => [e.laboOrderCode, e.teeth, e.cardCodes])).toEqual([[order.orderCode, [], [code]]]);
    });

    await test.step("a card run out is not worked under; back in date it is", async () => {
      ageCard(order.id);
      refusedWith(await postStage(page, line, [11], labo), ERR.laboOrderInvalid);
      restoreCard(order.id, 12);
    });

    await test.step("the activated slip of another line on the same plan covers nothing on this one", async () => {
      const other = await serviceLine(page, { service: WARRANTY_SERVICE, teeth: [31], planId: line.planId });
      const foreign = await passedNoToothSlip(page, line.patientId, other.lineId);
      expect((await activateWarranty(page, foreign.id, [slipCard(6)])).status).toBe(200);
      refusedWith(await postStage(page, line, [11], { kind: WarrantyKind.Labo, laboOrderId: foreign.id }), ERR.laboOrderInvalid);
    });

    await test.step("worked under the slip's card on every tooth of the line, and Tiếp tục bảo hành keeps it", async () => {
      const made = await postStage(page, line, [11, 21], labo);
      expect(made.status, made.text).toBe(200);
      expect(made.body).toMatchObject({ isGuarantee: true, warrantyKind: WarrantyKind.Labo, warrantyLaboOrderId: order.id });
      const continued = await call<StageView>(page, `${STAGES}/${made.body.id}/continue`, {
        method: "POST",
        branchId: line.branchId,
        json: {
          staffId: await doctorId(page, line.branchId),
          note: `e2e tiếp tục bảo hành phiếu ${runId()}`,
          serviceItemIds: [],
          toothCodes: [11, 21],
        },
      });
      expect(continued.status, continued.text).toBe(200);
      const read = await call<StageView>(page, `${STAGES}/${continued.body.id}`, { branchId: line.branchId });
      expect(read.body).toMatchObject({ isGuarantee: true, warrantyKind: WarrantyKind.Labo, warrantyLaboOrderId: order.id });
    });

    await test.step("any one tooth of a line with teeth, never none; no tooth on a line with none", async () => {
      // A line holds one open warranty at a time (Treatment:0033), so each line is fresh. Picking no tooth on a
      // line with teeth is refused as for any công đoạn (Treatment:0032) — a Nha khoa card is held to it too.
      for (const lineTeeth of [[11, 21], []]) {
        const own = await freshLine(page, lineTeeth);
        const slip = await passedNoToothSlip(page, own.patientId, own.lineId);
        expect((await completeLine(page, own)).status).toBe(200);
        expect((await activateWarranty(page, slip.id, [slipCard(12)])).status).toBe(200);
        const pick = { kind: WarrantyKind.Labo, laboOrderId: slip.id };
        if (lineTeeth.length > 0) refusedWith(await postStage(page, own, [], pick), ERR.teethRequired);
        const teeth = lineTeeth.slice(1);
        const made = await postStage(page, own, teeth, pick);
        expect(made.status, `${JSON.stringify(teeth)} ${made.text}`).toBe(200);
        expect(made.body).toMatchObject({ isGuarantee: true, warrantyKind: WarrantyKind.Labo, warrantyLaboOrderId: slip.id });
      }
    });
  });

  test("UI: Kích hoạt bảo hành of a slip with no tooth reads as the BA mock, then lands in Tổng quan after a reload", async ({
    page,
  }) => {
    const line = await freshLine(page, [11, 21]);
    const order = await passedNoToothSlip(page, line.patientId, line.lineId);
    const today = clinicToday();
    const dialog = workflowDialog(page);

    await page.goto(`/patient/${line.patientId}?branchId=${line.branchId}&tab=labo`);
    await assertRealApiTraffic(page, LABO_ORDERS);
    const row = page.locator("tbody tr.ant-table-row").first();
    await expect(row).toContainText("Hoàn thành");
    await row.getByRole("button", { name: /Kích hoạt bảo hành$/ }).click();
    await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Bảo hành");
    const box = dialog.getByRole("region", { name: "Kích hoạt bảo hành" });

    await test.step("header, Răng chip, the one card and the empty form", async () => {
      await expect(dialog.locator(".pd-labo-workflow-head")).toContainText("Hoàn thành");
      await expect(dialog.locator(".pd-labo-workflow-head")).toContainText("Bảo hành toàn bộ phiếu");
      await expect(dialog.locator(".pd-labo-step-hint")).toHaveText(
        "Phiếu Labo không chọn răng: bảo hành áp dụng cho toàn bộ phiếu, không gắn với từng răng.",
      );
      await expect(dialog.locator(".pd-labo-slip-scope-chip")).toHaveText("Toàn bộ phiếu");
      await expect(dialog.getByRole("tab", { name: "Kích hoạt bảo hành" })).toBeVisible();
      await expect(dialog.getByRole("tab", { name: "Tổng quan thẻ bảo hành (1)" })).toBeVisible();
      await expect(dialog.getByText("0/1 phiếu đã đủ thông tin")).toBeVisible();

      await expect(box.getByText("Phạm vi kích hoạt")).toBeVisible();
      await expect(box.locator(".pd-labo-warranty-pick-all")).toHaveCount(0);
      const picks = box.locator(".pd-labo-wpick");
      await expect(picks).toHaveCount(1);
      await expect(picks.locator(".pd-labo-wpick-no svg")).toHaveCount(1);
      await expect(picks.locator(".pd-labo-wpick-title")).toHaveText("Bảo hành Labo");
      await expect(picks).toContainText(`Đạt ${pickerDay(today)}`);
      await expect(box.getByRole("checkbox", { name: "Bảo hành Labo", exact: true })).toBeChecked();
      await expect(box.locator(".pd-labo-wready-label")).toContainText("0/1 phiếu");

      const cardHead = box.locator(".pd-labo-wsection-head").filter({ hasText: "Thẻ bảo hành · Toàn bộ phiếu" });
      await expect(cardHead).toBeVisible();
      // BA 2026-12-01: the card's head is its title and readiness — no slip no / Đạt caption in the middle.
      await expect(cardHead.locator(".pd-labo-warranty-step-caption")).toHaveCount(0);
      await expect(cardHead).not.toContainText("Đạt");

      // The Răng chip of the summary strip is shown whole, not clipped by its cell.
      const clipped = await dialog.locator(".pd-labo-slip-scope-chip").evaluate((el) => {
        const cell = el.parentElement!.getBoundingClientRect();
        const own = el.getBoundingClientRect();
        return own.right > cell.right + 0.5 || own.left < cell.left - 0.5;
      });
      expect(clipped, "«Toàn bộ phiếu» chip fits its Răng cell").toBe(false);
      await expect(box.locator(".pd-labo-wtooth-nav")).toHaveCount(0);
      const info = box.locator(".pd-labo-wtooth-info");
      await expect(info).toContainText("Phạm vi");
      await expect(info).toContainText("Bảo hành Labo");
      await expect(info).toContainText(`Đạt ${pickerDay(today)}`);

      const preview = box.locator(".pd-labo-warranty-preview");
      await expect(preview).toContainText("Bảo hành Labo");
      // Mock: the supplier on one row, "Phạm vi: toàn bộ phiếu …" on a row of its own.
      const what = (await preview.locator(".pd-labo-warranty-card-what").innerText()).split("\n");
      expect(what).toHaveLength(2);
      expect(what[1]).toMatch(/^Phạm vi: toàn bộ phiếu \S+/);
      // Lần bảo hành reads as on a tooth's card: 0 while it is typed.
      await expect(preview).toContainText("Lần bảo hành: 0");
      await expect(box.locator(".pd-labo-warranty-preview-teeth")).toContainText("Phạm vi thẻ bảo hành");
      await expect(box.locator(".pd-labo-warranty-preview-teeth li")).toHaveText(["Bảo hành Labo"]);

      await expect(dialog.locator(".pd-labo-footer-hint")).toHaveText("Còn 1 phiếu thiếu ngày bắt đầu hoặc thời hạn.");
      await expect(dialog.getByRole("button", { name: "Kích hoạt bảo hành (0/1 phiếu)" })).toBeDisabled();
    });

    await test.step("unticking the card leaves nothing to activate; ticking it brings the form back", async () => {
      const tick = box.getByRole("checkbox", { name: "Bảo hành Labo", exact: true });
      await tick.uncheck();
      await expect(box.getByRole("article", { name: "Bảo hành Labo" })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: /Kích hoạt bảo hành \(0\/0 phiếu\)/ })).toBeDisabled();
      await tick.check();
      await expect(box.getByRole("article", { name: "Bảo hành Labo" })).toBeVisible();
    });

    await test.step("start day and 6 tháng, then Kích hoạt", async () => {
      const card = box.getByRole("article", { name: "Bảo hành Labo" });
      await typeDate(card.getByLabel("Ngày bắt đầu bảo hành"), pickerDay(today));
      await card.locator(".pd-labo-warranty-duration").filter({ hasText: "6 tháng" }).click();
      await expect(dialog.locator(".pd-labo-footer-hint")).toHaveText("Phiếu đã đủ thông tin. Sẵn sàng kích hoạt.");
      await expect(box.locator(".pd-labo-wready-label")).toContainText("1/1 phiếu");
      await dialog.getByRole("button", { name: "Kích hoạt bảo hành (1/1 phiếu)" }).click();
      await expect(page.getByText("Đã kích hoạt bảo hành toàn bộ phiếu")).toBeVisible();
    });

    const saved = (await readBack(page, order.id)) as WarrantedSlip;
    expect(saved.status).toBe(LaboStatus.Warranty);
    expect(saved.slipWarranty!.warrantyMonths).toBe(6);
    expect(saved.slipWarranty!.warrantyStartDate).toBe(today);
    const code = saved.slipWarranty!.warrantyCardCode!;
    // R-1090: BH-{mã dòng dịch vụ}-{ddMMyyyy}-01, the line's first card of the day.
    expect(code).toMatch(new RegExp(`^BH-DT\\d+-\\d+-${pickerDay(today).replaceAll("/", "")}-01$`));

    await test.step("reloaded on tab 3: Tổng quan holds the activated card, Răng «Toàn bộ phiếu»", async () => {
      await page.goto(
        `/patient/${line.patientId}?branchId=${line.branchId}&tab=labo&laboModal=order&laboRowId=${order.id}&laboStep=warranty`,
      );
      await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Bảo hành");
      await expect(dialog.locator(".pd-labo-workflow-head")).toContainText("Bảo hành toàn bộ phiếu");
      await dialog.getByRole("tab", { name: "Tổng quan thẻ bảo hành (1)" }).click();
      const activated = dialog.locator(".pd-labo-woverview-cards .pd-labo-warranty-card--active");
      await expect(activated).toContainText(`Thẻ bảo hành · ${code}`);
      await expect(activated.getByRole("button", { name: "Chỉnh sửa" })).toHaveCount(0);
      await expect(activated).toContainText("Chưa bảo hành lần nào");
      await expect(dialog.locator(".pd-labo-woverview-cards .pd-labo-warranty-card--inactive")).toHaveCount(0);
      const tableRow = dialog.locator(".pd-labo-warranty-table tbody tr.ant-table-row");
      await expect(tableRow).toHaveCount(1);
      await expect(tableRow).toContainText("Toàn bộ phiếu");
      await expect(tableRow).toContainText(code);
      await expect(tableRow).toContainText("6 tháng");
      await expect(dialog.getByRole("button", { name: /Kích hoạt bảo hành \(/ })).toHaveCount(0);
    });
  });

  test("UI: the plan's Bảo hành tab and TIẾP TỤC BẢO HÀNH read the slip's card as «Toàn bộ phiếu»", async ({ page }) => {
    const line = await freshLine(page, [11, 21]);
    const order = await passedNoToothSlip(page, line.patientId, line.lineId);
    // Never offered under Tiếp tục bảo hành: a slip made on its own, and a slip of this line whose card ran out.
    // Both are made before the line is done — a done line takes no new Labo order (Labo:0010).
    const loose = await passedNoToothSlip(page, line.patientId);
    const expired = await passedNoToothSlip(page, line.patientId, line.lineId);
    expect((await completeLine(page, line)).status).toBe(200);
    expect((await activateWarranty(page, order.id, [slipCard(12)])).status).toBe(200);
    const code = ((await readBack(page, order.id)) as WarrantedSlip).slipWarranty!.warrantyCardCode!;
    expect((await activateWarranty(page, loose.id, [slipCard(12)])).status).toBe(200);
    expect((await activateWarranty(page, expired.id, [slipCard(6)])).status).toBe(200);
    ageCard(expired.id);

    await test.step("Thẻ bảo hành đã kích hoạt: Toàn bộ phiếu · supplier; Xem chi tiết opens the slip on its card", async () => {
      await page.goto(`/patient/${line.patientId}/treatment-plan/${line.planId}?branchId=${line.branchId}&planTab=warranty`);
      const cards = page.locator('section[aria-labelledby="pwt-cards-title"]');
      const row = cards.locator("tbody tr.ant-table-row").filter({ hasText: code });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(order.orderCode);
      await expect(row).toContainText(/Toàn bộ phiếu/);
      await expect(row).toContainText("Còn hạn");
      await row.getByRole("button", { name: "Xem chi tiết" }).click();
      const dialog = workflowDialog(page);
      await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Bảo hành");
      await expect(dialog.getByRole("article", { name: `Thẻ bảo hành · ${code}` })).toHaveAttribute("aria-current", "true");
      await expect(dialog.getByRole("button", { name: /Kích hoạt/ })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });

    await test.step("TIẾP TỤC BẢO HÀNH: the Labo card offers the slip as «Toàn bộ phiếu», every tooth picked", async () => {
      const panel = await openStageDialog(page, line);
      await panel.getByRole("tab", { name: /TIẾP TỤC BẢO HÀNH/ }).click();
      await panel.locator(`.pd-stage-picks button[data-line-id="${line.lineId}"]`).click();
      const form = panel.locator(`.pd-stage-form[data-item-id="continueWarranty:${line.lineId}"]`);
      const labo = form.locator(".pd-wcard--labo");
      await expect(labo).toBeEnabled();
      await labo.click();
      // Bác sĩ first, so its list and the Labo one are never open together.
      await form.locator("textarea").first().fill(`e2e bảo hành toàn bộ phiếu ${runId()}`);
      const doctor = form.locator(".ant-select").first();
      if ((await doctor.locator(".ant-select-content-has-value").count()) === 0) {
        await doctor.click();
        await page.locator(".ant-select-dropdown:visible .ant-select-item-option").first().click();
        await expect(page.locator(".ant-select-dropdown:visible")).toHaveCount(0);
      }

      await form.locator(".pd-wlabo-select").click();
      const option = page.locator(".ant-select-dropdown:visible .ant-select-item-option");
      await expect(option).toHaveCount(1);
      await expect(option).toContainText("Toàn bộ phiếu");
      await option.click();
      const chips = form.locator(".pd-stage-teeth > div > button:not(.pd-stage-chartbtn)");
      await expect(chips).toHaveCount(2);
      for (const chip of await chips.all()) await expect(chip).toHaveAttribute("aria-pressed", "true");
      const created = page.waitForResponse(
        (res) => res.request().method() === "POST" && res.url().endsWith("/api/v1/app/treatment-stages"),
      );
      await panel.getByRole("button", { name: "Tiếp tục bảo hành" }).click();
      const res = await created;
      expect(res.status(), await res.text()).toBe(200);
      const made = (await res.json()) as StageView & { teeth: { toothCode: number; selected: boolean }[] };
      expect(made).toMatchObject({ isGuarantee: true, warrantyKind: WarrantyKind.Labo, warrantyLaboOrderId: order.id });
      const read = await call<{ teeth: { toothCode: number; selected: boolean }[] }>(page, `${STAGES}/${made.id}`, {
        branchId: line.branchId,
      });
      expect(read.body.teeth!.filter((t) => t.selected).map((t) => t.toothCode).sort()).toEqual([11, 21]);
      await expect(page.locator(".pdt-wchip--labo")).toHaveText("Labo · Đã kích hoạt");
    });
  });
});
