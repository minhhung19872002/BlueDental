import { expect, test, type Page } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { OFF, setDayOff, type OffMark } from "./fixtures/lichNghi";
import { clinicToday, createRunStaff, deleteStaff, firstBranchId, type RunStaff } from "./fixtures/timekeepingStaff";

/**
 * "In lịch nghỉ" (BA 2026-12-01): the Lịch nghỉ board prints the month as the
 * clinic's paper form "DANH SÁCH ĐĂNG KÝ LỊCH NGHỈ THÁNG {M}" on A4 landscape —
 * one table per team, a column per day headed by its number and weekday, the
 * saved days off marked X (cả ngày) / S (sáng) / C (chiều). Only what the board
 * shows prints (search / team pick), and unsaved changes are left off with a
 * warning.
 *
 * Real stack: the run staff and their days off are saved through the real API,
 * admin signs in through the login screen, nothing is intercepted. Only
 * window.print is counted instead of opening the browser's dialog, so the
 * printed copy can be read under print media.
 */

const BOARD = "/api/v1/app/work-schedules";
const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Day `day` of the month after the clinic's today: always ahead, never locked. */
function nextMonthDay(day: number): string {
  const [y, m] = clinicToday().split("-").map(Number);
  return new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
}

const dayOf = (date: string) => Number(date.slice(8, 10));

/** "Lê An, T3 11/11:" — the start of a team-grid cell's accessible name. */
function cellName(staff: RunStaff, date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${staff.fullName}, ${DOW[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}:`;
}

test.describe("In lịch nghỉ", () => {
  let staff: RunStaff;
  let branchId: string;
  const marks: [string, OffMark][] = [
    [nextMonthDay(2), OFF.FullDay],
    [nextMonthDay(3), OFF.Morning],
    [nextMonthDay(4), OFF.Afternoon],
  ];

  async function signedIn(page: Page) {
    await page.addInitScript(() => {
      const w = window as Window & { printCalls?: number };
      w.printCalls = 0;
      w.print = () => {
        w.printCalls = (w.printCalls ?? 0) + 1;
      };
    });
    await login(page);
  }

  test("prints the shown staff's saved days off as the paper form, A4 landscape, pending changes left off", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    branchId = await firstBranchId(page);
    staff = await createRunStaff(page, branchId, `dp${runId()}`, { name: "In lịch nghỉ" });
    for (const [date, mark] of marks) await setDayOff(page, branchId, staff.id, date, mark);

    const target = marks[0][0];
    const loaded = page.waitForResponse((r) => r.url().includes(`${BOARD}?`) && r.request().method() === "GET");
    await page.goto(`/calendar?tab=timekeeping&date=${target}`);
    expect((await loaded).status()).toBe(200);

    // The button keeps the toolbar's right edge, loading or loaded (it used to jump there once the limit box came in).
    const printBtn = page.getByRole("button", { name: /^(printer )?In lịch nghỉ$/ });
    await expect(page.locator(".ws-limit")).toBeVisible();
    const [btnBox, barBox] = [await printBtn.boundingBox(), await page.locator(".ws-toolbar").boundingBox()];
    expect(Math.round((barBox?.x ?? 0) + (barBox?.width ?? 0) - ((btnBox?.x ?? 0) + (btnBox?.width ?? 0)))).toBe(0);

    // Narrow the board to the run staff: what is shown is what prints.
    await page.getByLabel("Tìm nhân viên").fill(staff.fullName);
    await expect(page.locator(".ws-namecol--member")).toHaveCount(1);

    // An unsaved mark on day 5 is not on the paper.
    const pendingDay = nextMonthDay(5);
    await page.getByRole("button", { name: cellName(staff, pendingDay) }).click();
    await expect(page.getByText("1 thay đổi chờ lưu")).toBeVisible();

    await printBtn.click();
    await expect(page.getByText("Còn 1 thay đổi chưa lưu — bản in chỉ có lịch nghỉ đã lưu.")).toBeVisible();
    expect(await page.evaluate(() => (window as Window & { printCalls?: number }).printCalls)).toBe(1);

    await page.emulateMedia({ media: "print" });
    const sheet = page.locator(".dop-print-sheet");
    await expect(sheet).toBeVisible();
    await expect(page.locator(".ws-board")).toBeHidden();

    const month = Number(target.slice(5, 7));
    const daysInMonth = new Date(Date.UTC(Number(target.slice(0, 4)), month, 0)).getUTCDate();
    await expect(sheet.locator("h1")).toHaveText(`DANH SÁCH ĐĂNG KÝ LỊCH NGHỈ THÁNG ${month}`, { useInnerText: true });
    await expect(sheet.locator("h2")).toHaveText(["CHƯA PHÂN NHÓM"]);

    const table = sheet.locator(".dop-table");
    const [numbers, weekdays] = [table.locator("thead tr").nth(0), table.locator("thead tr").nth(1)];
    await expect(numbers.locator("th")).toHaveCount(daysInMonth + 1);
    await expect(numbers.locator("th").nth(1)).toHaveText("1");
    await expect(numbers.locator("th").last()).toHaveText(String(daysInMonth));
    const firstDow = new Date(Date.UTC(Number(target.slice(0, 4)), month - 1, 1)).getUTCDay();
    await expect(weekdays.locator("th").first()).toHaveText(DOW[firstDow]);

    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator("th")).toHaveText(staff.fullName);
    const cells = rows.first().locator("td");
    await expect(cells).toHaveCount(daysInMonth);
    const expected = Array.from({ length: daysInMonth }, () => "");
    expected[dayOf(marks[0][0]) - 1] = "X";
    expected[dayOf(marks[1][0]) - 1] = "S";
    expected[dayOf(marks[2][0]) - 1] = "C";
    await expect(cells).toHaveText(expected);
    expect(dayOf(pendingDay), "the pending day stays blank").toBeGreaterThan(0);

    // A4 landscape less the 10mm side margins of every page: 277mm, 1047px at 96 dpi.
    const box = await sheet.locator("article").boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(1047);

    await page.screenshot({ path: testInfo.outputPath("day-off-print.png"), fullPage: true });
    await page.pdf({ path: testInfo.outputPath("day-off-print.pdf"), preferCSSPageSize: true, printBackground: true });
  });

  test.afterAll(async ({ browser }) => {
    if (!staff) return;
    const page = await browser.newPage();
    await login(page);
    for (const [date] of marks) await setDayOff(page, branchId, staff.id, date, OFF.None);
    await deleteStaff(page, staff.id);
    await page.close();
  });
});
