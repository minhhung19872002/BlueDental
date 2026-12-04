import { expect, test } from "@playwright/test";
import { login, runId } from "./fixtures/auth";
import { call } from "./fixtures/timekeepingStaff";

/**
 * Feature: tìm bệnh nhân theo cả cụm (R-1368, clinic chat 2026-12-04: "Huỳnh
 * văn" listed "Huỳnh Thị Thủy Vân" first — "%huynh van% luôn chứ a"). What is
 * typed is one phrase: its words must stand together and in order inside the
 * name (or code, phone, CCCD), still without Vietnamese marks. Both the Ctrl+K
 * palette's Bệnh nhân group and the /patient search box read
 * `GET /patients?Filter=`.
 *
 * Three patients shaped after the clinic's screenshot are created through the
 * real API from the page logged in through the login screen; the palette and
 * the list are then driven as a user would. Nothing is intercepted. Each name
 * ends in the run's token, so token-bearing phrases pick this run's rows only;
 * the bare "huynh van" relies on the list being newest first.
 */

const PATIENTS = "/api/v1/app/patients";
const BRANCH_ONE = "11111111-1111-1111-1111-111111111111";

interface Patient {
  id: string;
  fullName: string;
}

test.describe.serial("Tìm bệnh nhân theo cả cụm", () => {
  const run = runId();
  const token = `e2e${run}`;
  const created: Record<"khanh" | "van" | "anh", Patient | undefined> = { khanh: undefined, van: undefined, anh: undefined };

  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto(`/patient?branch=BD-001`);
  });

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await login(page);
    for (const patient of Object.values(created)) {
      if (patient) await call(page, `${PATIENTS}/${patient.id}/deactivate`, { method: "POST", branchId: BRANCH_ONE });
    }
    await page.close();
  });

  test("the API matches the typed words together and in order, without marks", async ({ page }) => {
    const people = {
      khanh: { lastName: "Huỳnh Văn", firstName: `Khánh ${token}` },
      van: { lastName: "Huỳnh Thị Thủy", firstName: `Vân ${token}` },
      anh: { lastName: "Nguyễn Huỳnh Văn", firstName: `Anh ${token}` },
    } as const;
    let n = 0;
    for (const [key, name] of Object.entries(people) as [keyof typeof people, (typeof people)[keyof typeof people]][]) {
      const res = await call<Patient>(page, PATIENTS, {
        method: "POST",
        branchId: BRANCH_ONE,
        json: { ...name, gender: 1, phoneNumber: `08${run}${n++}6`, dateOfBirth: "2001-03-04" },
      });
      expect(res.status, JSON.stringify(res.body.error)).toBe(200);
      created[key] = res.body;
    }

    const hits = async (filter: string, max = 20) => {
      const res = await call<{ items: Patient[] }>(
        page,
        `${PATIENTS}?Filter=${encodeURIComponent(filter)}&MaxResultCount=${max}`,
        { branchId: BRANCH_ONE },
      );
      expect(res.status, `search "${filter}"`).toBe(200);
      const ids = new Set(res.body.items.map((p) => p.id));
      return (Object.keys(created) as (keyof typeof created)[]).filter((k) => ids.has(created[k]?.id ?? ""));
    };

    // The clinic's case: the newest "huynh van" rows are Khánh and Văn Anh, not Thủy Vân.
    expect(await hits("Huỳnh văn"), "the screenshot's search").toEqual(["khanh", "anh"]);
    expect(await hits("huynh van"), "typed without marks").toEqual(["khanh", "anh"]);
    expect(await hits(`huynh van khanh ${token}`), "the whole name").toEqual(["khanh"]);
    expect(await hits(`HUỲNH VĂN ANH ${token}`), "a phrase from the middle, upper case").toEqual(["anh"]);
    expect(await hits(`  thuy   van ${token} `), "extra spaces are one").toEqual(["van"]);
    expect(await hits(`huynh van ${token}`), "words apart are no match").toEqual([]);
    expect(await hits(`van huynh khanh ${token}`), "words out of order are no match").toEqual([]);
    expect(await hits(`08${run}06`), "the phone still finds it").toEqual(["khanh"]);
  });

  test("the header search lists only the phrase's patients", async ({ page }) => {
    test.skip(!created.anh, "the patients were not created");
    await page.locator(".app-header-search").click();
    await page.locator(".app-search-field").fill("Huỳnh văn");

    const group = page.locator('section.app-search-group[aria-label="Bệnh nhân"]');
    const ours = group.locator(".app-search-hit").filter({ hasText: new RegExp(token, "i") });
    await expect(ours).toHaveCount(2, { timeout: 15_000 });
    await expect(ours.nth(0)).toContainText(/Huỳnh Văn Anh|Huỳnh Văn Khánh/i);
    await expect(group.locator(".app-search-hit").filter({ hasText: /Thủy Vân/i })).toHaveCount(0);
  });

  test("the patient list's search box matches the same phrase", async ({ page }) => {
    test.skip(!created.anh, "the patients were not created");
    const box = page.getByRole("searchbox");
    const rows = page.getByRole("row").filter({ hasText: new RegExp(token, "i") });

    await box.fill(`huynh van anh ${token}`);
    await expect(rows).toHaveCount(1, { timeout: 15_000 });
    await expect(rows).toContainText(/Nguyễn Huỳnh Văn Anh/i);

    await box.fill(`huynh van ${token}`);
    await expect(rows).toHaveCount(0, { timeout: 15_000 });

    await box.fill(`thuy van ${token}`);
    await expect(rows).toHaveCount(1, { timeout: 15_000 });
    await expect(rows).toContainText(/Huỳnh Thị Thủy Vân/i);
  });

  test("CSKH Gửi tin's customer search reads the same phrase", async ({ page }) => {
    test.skip(!created.anh, "the patients were not created");
    const names = async (filter: string) => {
      const res = await call<{ patientId: string; name: string }[]>(
        page,
        `/api/v1/app/message-sends/customers?filter=${encodeURIComponent(filter)}`,
        { branchId: BRANCH_ONE },
      );
      expect(res.status, `search "${filter}"`).toBe(200);
      return res.body.filter((c) => c.name.includes(token)).map((c) => c.name);
    };

    expect(await names(`huynh van anh ${token}`)).toEqual([`Nguyễn Huỳnh Văn Anh ${token}`]);
    expect(await names(`huynh van ${token}`), "words apart are no match").toEqual([]);
    expect(await names(`khanh ${token}`)).toEqual([`Huỳnh Văn Khánh ${token}`]);
  });
});
