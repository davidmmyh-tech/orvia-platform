import { expect, test } from "./test";
import { setUpStore, signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import type { Page } from "@playwright/test";

/**
 * The simulated model repeats what it is asked, so a working summary that is a plan in JSON comes
 * back as the Team chat's answer.
 */
const PLAN = JSON.stringify({
  direction: "Warm and giftable: candle light, wrapped boxes, the last days before the holiday.",
  tasks: [
    { role: "web", what: "A landing page for the gift sets", products: ["Classic tote"], waitsFor: null, brief: { page: { purpose: "Sell the gift sets before the holiday", sections: ["Open on the sets, wrapped", "What is inside each set"] } } },
    { role: "designer", what: "A banner for the page", products: [], waitsFor: 1 },
    { role: "social", what: "Three posts announcing it", products: [], waitsFor: null },
  ],
});

/** A plan of one task, the posts: once it is approved the campaign is created. */
const POSTS_ONLY = JSON.stringify({ tasks: [{ role: "social", what: "A post announcing the gift sets", products: [], waitsFor: null }] });

const TEXT = {
  en: { team: "Your team", campaigns: "Campaigns", summary: "Summary", dialog: "Working summary", write: "Write one", save: "Save summary", close: "Close" },
  ar: { team: "فريقك", campaigns: "الحملات", summary: "الملخص", dialog: "ملخص الشغل", write: "اكتب ملخص", save: "احفظ الملخص", close: "اقفل" },
};

/** A campaign whose summary is the plan the simulated Team chat will answer. Every workspace has the whole team. */
async function campaignWithTeam(page: Page, goal: string, locale: "en" | "ar" = "en", plan = PLAN) {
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
  await expect(page).toHaveURL(campaign);
}

test.describe("a campaign's plan (docs/features/plan-and-tasks.md)", () => {
  test("an owner asks the Team chat for a plan, changes it and approves it; its first task runs and the campaign is being prepared", async ({ page }, testInfo) => {
    // One journey with three waits on the worker (a first draft, a draft written again, the next task): more than the usual minute.
    test.setTimeout(180_000);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 70");
    await campaignWithTeam(page, "Winter launch for the gift sets");
    // The plan names the Web designer for a landing page, which only a store with an address can have.
    await setUpStore(page, "plan-store-70");
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Plan", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan" })).toBeVisible();

    await expect(page.getByRole("heading", { level: 2, name: "No plan yet" })).toBeVisible();
    await page.getByRole("button", { name: "Ask for a plan" }).click();
    const tasks = page.getByRole("list", { name: "Tasks" });
    await expect(tasks.getByRole("heading", { level: 3 })).toHaveText(["1. Web designer", "2. Designer", "3. Social manager"]);
    await expect(tasks.getByText("Products: Classic tote")).toBeVisible();
    await expect(tasks.getByText("Starts after 1. Web designer is approved")).toBeVisible();
    await expect(page.getByText(/^Credits used for the plan: [1-9]\d*$/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("plan-draft.png"), fullPage: true });

    // The plan carries decisions (plans/17, stage 3): the campaign's direction at the top, and what was decided for a task on its line.
    const direction = page.getByRole("region", { name: "Direction", exact: true });
    await expect(direction).toContainText("Warm and giftable: candle light, wrapped boxes, the last days before the holiday.");
    const decided = tasks.getByRole("region", { name: "What was decided for 1. Web designer" });
    await expect(decided).toContainText("What it is for: Sell the gift sets before the holiday");
    await expect(decided.getByRole("list", { name: "Sections" }).getByRole("listitem")).toHaveText(["1.Open on the sets, wrapped", "2.What is inside each set"]);
    // The direction is the person's to write: one thing open at a time.
    await direction.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("button", { name: "Approve the plan" })).toBeDisabled();
    await direction.getByLabel("The campaign's direction").fill("Warm and giftable, by candle light.");
    await direction.getByRole("button", { name: "Done" }).click();
    await expect(direction).toContainText("Warm and giftable, by candle light.");
    await expect(direction.getByRole("textbox")).toHaveCount(0);
    // A line's decisions are edited with its text: a section is added, as a row opened alone.
    await page.getByRole("button", { name: "Edit task 1. Web designer" }).click();
    await page.getByRole("button", { name: "Add a section" }).click();
    await page.getByRole("textbox", { name: "Section 3" }).fill("Free delivery this week");
    await page.screenshot({ path: testInfo.outputPath("plan-brief-edit.png"), fullPage: true });
    await page.getByRole("button", { name: "Done" }).last().click();
    await expect(decided.getByRole("list", { name: "Sections" }).getByRole("listitem")).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath("plan-decisions.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("plan-decisions-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });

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
    // The worker runs the Web designer's task; the page follows it without a reload.
    await expect(tasks.getByText("Needs review")).toBeVisible({ timeout: 45_000 });
    await expect(tasks.getByText(/^Credits used: [1-9]\d*$/)).toBeVisible();
    await expect(page.getByText(/Approved by Test Owner on /)).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit task|Approve the plan|Ask again/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("plan-approved.png"), fullPage: true });

    // It stays after a reload, and the campaign says where it is.
    await page.reload();
    await expect(tasks.getByText("Waiting")).toBeVisible();

    // The draft is read from its row and sent back with a note; the Web designer writes it again.
    const plan = page.url();
    await page.getByRole("button", { name: "Review the draft of task 1. Web designer" }).click();
    const draft = page.getByRole("dialog", { name: "The Web designer's draft" });
    await expect(draft.getByText(/Draft 1 · /)).toBeVisible();
    // The draft shows the brief it was given: the direction and what was decided, read only now.
    const given = draft.getByRole("region", { name: "What was decided" });
    await expect(given).toContainText("Direction: Warm and giftable, by candle light.");
    await expect(given.getByRole("list", { name: "Sections" }).getByRole("listitem")).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath("draft-brief.png") });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("draft-brief-phone.png") });
    await page.setViewportSize({ width: 1280, height: 720 });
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
    await page.getByRole("button", { name: "Open the Web designer: 1 to review" }).click();
    await page.screenshot({ path: testInfo.outputPath("room-to-review.png") });
    await page.getByRole("button", { name: "Review the Web designer's work" }).click();
    const work = page.getByRole("dialog", { name: "The Web designer's work" });
    await work.getByRole("button", { name: /^Approve/ }).click();
    // Decided: it leaves the list of what waits, and stays in the history.
    await expect(work.getByText("Nothing to review right now.")).toBeVisible();
    await work.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("list", { name: "The Web designer's work history" }).getByText("Approved", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Back to your team" }).click();
    await expect(page.getByRole("button", { name: /Open the Web designer: / })).toHaveCount(0);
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

    await campaignWithTeam(page, "Winter launch for the gift sets", "en", JSON.stringify({ tasks: [{ role: "social", what: "A post announcing the gift sets", products: [], waitsFor: null }] }));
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

  test("the flow says where you are: what approving costs, a count on Tasks while a draft waits, and what happens once it is approved (plans/17, stage 2)", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 73");
    await campaignWithTeam(page, "Winter launch for the gift sets", "en", POSTS_ONLY);
    await page.getByRole("link", { name: "Plan", exact: true }).click();
    // Asking is charged, and says so before.
    await expect(page.getByText(/^Asking for a plan uses credits\./)).toBeVisible();
    await page.getByRole("button", { name: "Ask for a plan" }).click();
    await expect(page.getByText(/^Approving starts the work and uses credits\. You see what each draft used, and nothing is posted or published until you approve it\./)).toContainText(/credits left\./);
    await page.getByRole("button", { name: "Approve the plan" }).click();

    // The draft is ready: Tasks in the side menu counts it, on any page.
    const review = page.getByRole("button", { name: "Review the draft of task 1. Social manager" });
    await expect(review).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole("link", { name: /^Tasks/ }).getByLabel("1 task waiting for you")).toHaveText("1", { timeout: 45_000 });
    await page.screenshot({ path: testInfo.outputPath("tasks-count.png"), fullPage: true });

    // Approving says what happens next, with the way there; the count goes with it.
    await review.click();
    const draft = page.getByRole("dialog", { name: "The Social manager's draft" });
    await draft.getByRole("button", { name: /^Approve/ }).click();
    await expect(draft.getByText("Its posts are on your calendar.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("after-approve.png") });
    await expect(page.getByRole("link", { name: /^Tasks/ }).getByLabel(/waiting for you/)).toHaveCount(0);
    await draft.getByRole("link", { name: "Open the calendar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();

    // This account has no plan, so its post will not go out: the calendar says so above the month, with why and the way on (the post is tomorrow).
    const tomorrow = new Date(Date.now() + 86_400_000);
    if (tomorrow.getMonth() !== new Date().getMonth()) await page.getByRole("button", { name: "Next month" }).click();
    await expect(page.getByText("1 post in this month will not go out as it is")).toBeVisible();
    await expect(page.getByText("Waiting for a plan that includes marketing: 1")).toBeVisible();
    // Said once: the general notice is not shown above it.
    await expect(page.getByText("Connecting accounts and posting need a plan that includes marketing.")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("calendar-blocked.png"), fullPage: true });
    // On a phone there is no hover: the reason is written under the post.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.getByText("This post will not go out as it is. Posting needs a plan that includes marketing.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("calendar-blocked-phone.png"), fullPage: true });
  });

  test("the flow says where you are, in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 74", "ar");
    await campaignWithTeam(page, "إطلاق الشتاء لأطقم الهدايا", "ar", POSTS_ONLY);
    await page.getByRole("link", { name: "الخطة", exact: true }).click();
    await page.getByRole("button", { name: "اطلب خطة" }).click();
    await expect(page.getByText(/^لما توافق، الشغل بيبدأ وبيستخدم رصيد/)).toBeVisible();
    await page.getByRole("button", { name: "وافق على الخطة" }).click();
    const review = page.getByRole("button", { name: /^راجع مسودة المهمة 1\./ });
    await expect(review).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole("link", { name: /^المهام/ }).getByLabel("مهمة واحدة مستنياك")).toBeVisible({ timeout: 45_000 });
    await review.click();
    const draft = page.getByRole("dialog");
    await draft.getByRole("button", { name: /^وافق/ }).click();
    await expect(draft.getByText("منشوراتها على التقويم بتاعك.")).toBeVisible();
    await expect(draft.getByRole("link", { name: "افتح التقويم" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("after-approve-ar.png") });
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 71", "ar");
    await campaignWithTeam(page, "إطلاق الشتاء لأطقم الهدايا", "ar");
    await setUpStore(page, "plan-store-71");
    await page.getByRole("link", { name: "الخطة", exact: true }).click();
    await page.getByRole("button", { name: "اطلب خطة" }).click();
    await expect(page.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeVisible();
    await page.getByRole("button", { name: "وافق على الخطة" }).click();
    await expect(page.getByText("مستنية مهمة تانية")).toBeVisible();
    await expect(page.getByText("محتاجة مراجعة")).toHaveCount(2, { timeout: 45_000 });
    await expect(page.getByText(/^الرصيد المستخدم: /)).toHaveCount(2);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("plan-ar.png"), fullPage: true });
  });
});
