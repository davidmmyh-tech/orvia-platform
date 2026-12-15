import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("team roles (docs/features/team-roles.md)", () => {
  test("an owner hires roles for the workspace and lets one go; the choice stays after a reload", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 60");
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your team" })).toBeVisible();

    const roles = page.getByRole("list", { name: "Roles" });
    await expect(roles.getByRole("heading", { level: 2 })).toHaveText(["Strategist", "Copywriter", "Social manager", "Designer"]);
    await expect(roles.getByText("Not hired")).toHaveCount(4);

    await page.getByRole("button", { name: "Hire the Strategist" }).click();
    await expect(page.getByRole("button", { name: "Let the Strategist go" })).toBeVisible();
    await page.getByRole("button", { name: "Hire the Designer" }).click();
    await expect(page.getByRole("button", { name: "Let the Designer go" })).toBeVisible();
    await expect(roles.getByText("Hired", { exact: true })).toHaveCount(2);
    await expect(roles.getByText(/^Hired by Test Owner on /)).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath("team.png"), fullPage: true });

    await page.getByRole("button", { name: "Let the Strategist go" }).click();
    await expect(page.getByRole("button", { name: "Hire the Strategist" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Let the Designer go" })).toBeVisible();
    await expect(roles.getByText("Hired", { exact: true })).toHaveCount(1);
    // Analysis is asked in a campaign's chat, not hired.
    await page.getByRole("link", { name: "Open campaigns" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Campaigns" })).toBeVisible();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 61", "ar");
    await page.getByRole("link", { name: "فريقك", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "فريقك" })).toBeVisible();
    await page.getByRole("button", { name: "توظيف المصمم" }).click();
    await expect(page.getByRole("button", { name: "إنهاء عمل المصمم" })).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("team-ar.png"), fullPage: true });
  });
});
