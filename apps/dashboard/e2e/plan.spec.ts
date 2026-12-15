import { expect, test } from "./test";
import { signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import type { Page } from "@playwright/test";

/**
 * The simulated model repeats what it is asked, so a working summary that is a plan in JSON comes
 * back as the Strategist's answer.
 */
const PLAN = JSON.stringify({
  tasks: [
    { role: "copywriter", what: "A landing page for the gift sets", products: ["Classic tote"], waitsFor: null },
    { role: "designer", what: "A banner for the page", products: [], waitsFor: 1 },
    { role: "social", what: "Three posts announcing it", products: [], waitsFor: null },
  ],
});

const TEXT = {
  en: { team: "Your team", campaigns: "Campaigns", summary: "Summary", dialog: "Working summary", write: "Write one", save: "Save summary", close: "Close" },
  ar: { team: "فريقك", campaigns: "الحملات", summary: "الملخص", dialog: "ملخص العمل", write: "اكتب ملخصًا", save: "حفظ الملخص", close: "إغلاق" },
};

/** A campaign whose summary is the plan the simulated Strategist will answer, with the roles hired. */
async function campaignWithTeam(page: Page, goal: string, hire: string[], locale: "en" | "ar" = "en") {
  const text = TEXT[locale];
  await startCampaign(page, goal, locale);
  const campaign = page.url();
  await page.getByRole("button", { name: text.summary }).click();
  const summary = page.getByRole("dialog", { name: text.dialog });
  await summary.getByRole("button").filter({ hasNotText: text.close }).first().click();
  await summary.getByRole("textbox").fill(PLAN);
  await summary.getByRole("button", { name: text.save }).click();
  await expect(summary.getByRole("textbox")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: text.team, exact: true }).click();
  for (const name of hire) await page.getByRole("button", { name }).click();
  await page.goto(campaign);
}

test.describe("a campaign's plan (docs/features/plan-and-tasks.md)", () => {
  test("an owner asks the Strategist for a plan, changes it and approves it; the campaign is then being prepared", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 70");
    await campaignWithTeam(page, "Winter launch for the gift sets", []);
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();

    // Without a Strategist there is nobody to plan: the page says who to hire.
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan" })).toBeVisible();
    await expect(page.getByText("Hire your Strategist first")).toBeVisible();
    await page.getByRole("link", { name: "Open your team" }).click();
    for (const role of ["Strategist", "Copywriter", "Social manager", "Designer"]) {
      await page.getByRole("button", { name: `Hire the ${role}` }).click();
      await expect(page.getByRole("button", { name: `Let the ${role} go` })).toBeVisible();
    }
    await page.goBack();

    await expect(page.getByRole("heading", { level: 2, name: "No plan yet" })).toBeVisible();
    await page.getByRole("button", { name: "Ask for a plan" }).click();
    const tasks = page.getByRole("list", { name: "Tasks" });
    await expect(tasks.getByRole("heading", { level: 3 })).toHaveText(["1. Copywriter", "2. Designer", "3. Social manager"]);
    await expect(tasks.getByText("Products: Classic tote")).toBeVisible();
    await expect(tasks.getByText("Starts after 1. Copywriter is approved")).toBeVisible();
    await expect(page.getByText(/^Credits used for the plan: [1-9]\d*$/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("plan-draft.png"), fullPage: true });

    // One task is changed, one removed.
    await page.getByRole("button", { name: "Edit task 2. Designer" }).click();
    await expect(page.getByRole("button", { name: "Approve the plan" })).toBeDisabled();
    await page.getByLabel("What to make").fill("A wide banner for the page");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(tasks.getByText("A wide banner for the page")).toBeVisible();
    await page.getByRole("button", { name: "Remove task 3. Social manager" }).click();
    await expect(tasks.getByRole("heading", { level: 3 })).toHaveCount(2);

    await page.getByRole("button", { name: "Approve the plan" }).click();
    await expect(tasks.getByText("Queued")).toBeVisible();
    await expect(tasks.getByText("Waiting")).toBeVisible();
    await expect(page.getByText(/Approved by Test Owner on /)).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit task|Approve the plan|Ask again/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("plan-approved.png"), fullPage: true });

    // It stays after a reload, and the campaign says where it is.
    await page.reload();
    await expect(tasks.getByText("Waiting")).toBeVisible();
    await page.getByRole("link", { name: "Back to the campaign" }).click();
    await expect(page.getByText("Being prepared", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await expect(page.getByRole("list", { name: "Campaigns" }).getByText("Being prepared")).toBeVisible();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 71", "ar");
    await campaignWithTeam(page, "إطلاق الشتاء لأطقم الهدايا", ["توظيف المخطط الاستراتيجي", "توظيف كاتب المحتوى", "توظيف مدير السوشيال ميديا", "توظيف المصمم"], "ar");
    await page.getByRole("link", { name: "الخطة", exact: true }).click();
    await page.getByRole("button", { name: "اطلب خطة" }).click();
    await expect(page.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeVisible();
    await page.getByRole("button", { name: "وافق على الخطة" }).click();
    await expect(page.getByText("تنتظر مهمة أخرى")).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("plan-ar.png"), fullPage: true });
  });
});
