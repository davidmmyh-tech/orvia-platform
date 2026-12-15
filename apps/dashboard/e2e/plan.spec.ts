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

/** A campaign whose summary is the plan the simulated Strategist will answer. Every workspace starts with the whole team; each of `letGo` is let go in the team room first. */
async function campaignWithTeam(page: Page, goal: string, letGo: string[], locale: "en" | "ar" = "en", plan = PLAN) {
  const text = TEXT[locale];
  await startCampaign(page, goal, locale);
  const campaign = page.url();
  await page.getByRole("button", { name: text.summary }).click();
  const summary = page.getByRole("dialog", { name: text.dialog });
  await summary.getByRole("button").filter({ hasNotText: text.close }).first().click();
  await summary.getByRole("textbox").fill(plan);
  await summary.getByRole("button", { name: text.save }).click();
  await expect(summary.getByRole("textbox")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: text.team, exact: true }).click();
  for (const role of letGo) {
    await page.getByRole("button", { name: `Open the ${role}`, exact: true }).click();
    await page.getByRole("button", { name: `Let the ${role} go` }).click();
    await expect(page.getByRole("button", { name: `Hire the ${role} back` })).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await page.goto(campaign);
}

test.describe("a campaign's plan (docs/features/plan-and-tasks.md)", () => {
  test("an owner asks the Strategist for a plan, changes it and approves it; its first task runs and the campaign is being prepared", async ({ page }, testInfo) => {
    // One journey with three waits on the worker (a first draft, a draft written again, the next task): more than the usual minute.
    test.setTimeout(180_000);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 70");
    await campaignWithTeam(page, "Winter launch for the gift sets", ["Strategist"]);
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();

    // Without a Strategist there is nobody to plan: the page says who to hire back.
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan" })).toBeVisible();
    await expect(page.getByText("Hire your Strategist back first")).toBeVisible();
    await page.getByRole("link", { name: "Open your team" }).click();
    await page.getByRole("button", { name: "Open the Strategist, who was let go" }).click();
    await page.getByRole("button", { name: "Hire the Strategist back" }).click();
    await expect(page.getByRole("button", { name: "Let the Strategist go" })).toBeVisible();
    await page.keyboard.press("Escape");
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
    await expect(tasks.getByText("Waiting")).toBeVisible();
    // The worker runs the Copywriter's task; the page follows it without a reload.
    await expect(tasks.getByText("Needs review")).toBeVisible({ timeout: 45_000 });
    await expect(tasks.getByText(/^Credits used: [1-9]\d*$/)).toBeVisible();
    await expect(page.getByText(/Approved by Test Owner on /)).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit task|Approve the plan|Ask again/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("plan-approved.png"), fullPage: true });

    // It stays after a reload, and the campaign says where it is.
    await page.reload();
    await expect(tasks.getByText("Waiting")).toBeVisible();

    // The draft is read from its row and sent back with a note; the Copywriter writes it again.
    const plan = page.url();
    await page.getByRole("button", { name: "Review the draft of task 1. Copywriter" }).click();
    const draft = page.getByRole("dialog", { name: "The Copywriter's draft" });
    await expect(draft.getByText(/Draft 1 · /)).toBeVisible();
    await draft.getByRole("button", { name: /^Ask for changes/ }).click();
    await draft.getByLabel("What should change?").fill("Shorter, and open with the free delivery.");
    await draft.getByRole("button", { name: "Send back" }).click();
    await expect(draft.getByText(/Draft 2 · /)).toBeVisible({ timeout: 45_000 });
    await expect(draft.getByText("Needs review")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("draft-review.png") });
    await page.keyboard.press("Escape");

    // The team room says who has something to review, and it is approved there.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await page.getByRole("button", { name: "Open the Copywriter: 1 to review" }).click();
    await page.screenshot({ path: testInfo.outputPath("room-to-review.png") });
    await page.getByRole("button", { name: "Review the Copywriter's work" }).click();
    const work = page.getByRole("dialog", { name: "The Copywriter's work" });
    await work.getByRole("button", { name: /^Approve/ }).click();
    // Decided: it leaves the list of what waits, and stays in the history.
    await expect(work.getByText("Nothing to review right now.")).toBeVisible();
    await work.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("list", { name: "The Copywriter's work history" }).getByText("Approved", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Back to your team" }).click();
    await expect(page.getByRole("button", { name: /Open the Copywriter: / })).toHaveCount(0);
    // The Designer's task waited for it: it is no longer waiting.
    await page.goto(plan);
    await expect(tasks.getByText("Approved", { exact: true })).toBeVisible();
    await expect(tasks.getByText("Waiting")).toHaveCount(0, { timeout: 45_000 });
    await page.getByRole("link", { name: "Back to the campaign" }).click();
    await expect(page.getByText("Being prepared", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await expect(page.getByRole("list", { name: "Campaigns" }).getByText("Being prepared")).toBeVisible();
  });

  test("a created campaign's posts are stored; they stand on the calendar at once, and an owner changes one (docs/features/posts-and-calendar.md)", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 72");
    // Nothing to show before any campaign is created.
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "No posts yet" })).toBeVisible();

    await campaignWithTeam(page, "Winter launch for the gift sets", [], "en", JSON.stringify({ tasks: [{ role: "social", what: "A post announcing the gift sets", products: [], waitsFor: null }] }));
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await page.getByRole("button", { name: "Ask for a plan" }).click();
    await page.getByRole("button", { name: "Approve the plan" }).click();
    await page.getByRole("button", { name: "Review the draft of task 1. Social manager" }).click({ timeout: 45_000 });
    const draft = page.getByRole("dialog", { name: "The Social manager's draft" });
    await draft.getByRole("button", { name: /^Approve/ }).click();
    await expect(draft.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Back to the campaign" }).click();
    await expect(page.getByText("Created", { exact: true })).toBeVisible();

    // Its post is on the calendar already, tomorrow at 9:00: no step for the person.
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    const tomorrow = new Date(Date.now() + 86_400_000);
    const month = (date: Date) => new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(date);
    if (month(tomorrow) !== month(new Date())) await page.getByRole("button", { name: "Next month" }).click();
    const cell = page.getByRole("gridcell", { name: new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(tomorrow), exact: true });
    await expect(cell.getByRole("button")).toContainText("9:00");
    await expect(page.getByText(/To schedule/)).toHaveCount(0);
    // The owner changes its words; it keeps its day.
    await cell.getByRole("button").click();
    const post = page.getByRole("dialog", { name: "Post" });
    await post.getByLabel("Caption").fill("Gift sets are here.");
    await post.getByLabel("Hashtags").fill("#gifts winter");
    await post.getByRole("button", { name: "Save" }).click();
    await expect(post).toHaveCount(0);
    await expect(cell.getByRole("button", { name: "Open the post: Gift sets are here." })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("calendar.png"), fullPage: true });

    // It stays after a reload.
    await page.reload();
    if (month(tomorrow) !== month(new Date())) await page.getByRole("button", { name: "Next month" }).click();
    await expect(cell.getByRole("button", { name: "Open the post: Gift sets are here." })).toBeVisible();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 71", "ar");
    await campaignWithTeam(page, "إطلاق الشتاء لأطقم الهدايا", [], "ar");
    await page.getByRole("link", { name: "الخطة", exact: true }).click();
    await page.getByRole("button", { name: "اطلب خطة" }).click();
    await expect(page.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeVisible();
    await page.getByRole("button", { name: "وافق على الخطة" }).click();
    await expect(page.getByText("تنتظر مهمة أخرى")).toBeVisible();
    await expect(page.getByText("بحاجة إلى مراجعة")).toHaveCount(2, { timeout: 45_000 });
    await expect(page.getByText(/^الرصيد المستخدم: /)).toHaveCount(2);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("plan-ar.png"), fullPage: true });
  });
});
