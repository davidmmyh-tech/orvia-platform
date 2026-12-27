import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/**
 * The work the simulated Team chat proposes: the model repeats the message, so a message holding a
 * block comes back with it. A campaign with its direction, the posts, and the Designer's pictures
 * with what one of them shows (plans/17, stage 3).
 */
function proposal(goal: string, direction: string, posts: string, pictures: string, shows: string): string {
  const work = { items: [{ kind: "campaign", goal, direction, tasks: [{ role: "social", what: posts }, { role: "designer", what: pictures, waitsFor: 1, brief: { pictures: [{ shows, format: "square" }] } }] }] };
  return `\`\`\`proposal work ${JSON.stringify(work)} \`\`\``;
}

/** The Team chat (docs/features/ai-and-chat.md, Chats). */
test.describe("the Team chat", () => {
  test("an owner starts a chat from the menu, gets an answer, finds it in the list, renames it and starts another", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 90");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Team chat", exact: true }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/);
    const chats = page.getByRole("complementary", { name: "Chats" });
    await expect(chats.getByText("No chats yet. Start one: your team answers from your brief.")).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("empty.png") });
    await page.getByRole("button", { name: "What the chat can do" }).click();
    await expect(page.getByRole("dialog", { name: "What the chat can do" }).getByText("Plan a campaign")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("help.png") });
    await page.keyboard.press("Escape");

    await page.getByRole("textbox", { name: "Message" }).fill("Ideas for a spring sale");
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toBeVisible();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\?c=[0-9a-f-]{36}$/);
    await expect(chats.getByRole("button", { name: /^Ideas for a spring sale/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("chat.png") });
    // The same screen at a phone's width: the conversation alone, the list one tap away.
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("chat-phone.png") });
    await page.setViewportSize({ width: 1280, height: 720 });

    await chats.getByRole("button", { name: "More for Ideas for a spring sale" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename this chat" });
    await dialog.getByRole("textbox", { name: "Name" }).fill("Spring plans");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(chats.getByRole("button", { name: /^Spring plans/ })).toBeVisible();

    // A new chat is a page of its own; the first stays in the list and opens again as it was.
    await chats.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toHaveCount(0);
    await chats.getByRole("button", { name: /^Spring plans/ }).click();
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toBeVisible();
  });

  test("the Team chat proposes the work as one card; confirming it starts the campaign and its plan (docs/features/ai-and-chat.md, Proposals)", async ({ page }, testInfo) => {
    // The journey ends with a wait on the worker (the first draft, on the campaign's page): more than the usual minute.
    test.setTimeout(120_000);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 94");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Team chat", exact: true }).click();
    // The simulated model repeats the message, so a message holding a block comes back with it.
    const block = proposal("Spring sale", "Fresh and light: spring flowers, open windows, one clear offer.", "Three posts for the sale", "A picture for each post", "The sale banner over spring flowers");
    await page.getByRole("textbox", { name: "Message" }).fill(`Plan our spring sale ${block}`);
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    const card = page.getByRole("region", { name: "Work for your team" });
    await expect(card).toBeVisible();
    // One item, the campaign's, with who it is handed to; inside it, each task and who makes it.
    const item = card.getByRole("list", { name: "The work, by who does it" }).getByRole("listitem").first();
    await expect(item).toContainText("Team chat · A campaign for your team");
    // No landing page here: a store with no address yet cannot have one, so a plan naming the Web designer would be refused.
    await expect(item).toContainText("1.Social manager: Three posts for the sale");
    await expect(item).toContainText("2.Designer: A picture for each post (after task 1)");
    // The card carries the decisions (plans/17, stage 3): the campaign's direction, and under a task what was decided for it.
    await expect(item).toContainText("Direction: Fresh and light: spring flowers, open windows, one clear offer.");
    await expect(item.getByRole("list", { name: "Pictures" }).getByRole("listitem")).toHaveText([/The sale banner over spring flowers/]);
    // Both can be changed before confirming: the direction, and one task's decisions at a time.
    await card.getByRole("button", { name: /^Change: / }).click();
    const edit = page.getByRole("dialog", { name: "Change before confirming" });
    await edit.getByLabel("The campaign's direction").fill("Fresh and light: spring flowers and one clear offer.");
    await edit.getByRole("button", { name: "Change what was decided for task 2" }).click();
    await edit.getByRole("button", { name: "Add a picture" }).click();
    await edit.getByRole("textbox", { name: "What it shows" }).fill("The tote on a picnic blanket");
    await page.screenshot({ path: testInfo.outputPath("proposal-edit.png") });
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(item).toContainText("Direction: Fresh and light: spring flowers and one clear offer.");
    await expect(item.getByRole("list", { name: "Pictures" }).getByRole("listitem")).toHaveCount(2);
    // Beside Confirm: what confirming does and costs. And what it will not do by itself, with no channel connected.
    await expect(card.getByText(/^Confirming starts the work and uses credits\. You see what each draft used, and nothing is posted or published until you approve it\./)).toBeVisible();
    await expect(card.getByText(/No social account is connected yet/)).toBeVisible();
    // The reply shows its words only: the block is the card.
    await expect(page.getByText("Test reply: Plan our spring sale", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("proposal.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("proposal-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card.getByText("With your team")).toBeVisible();
    // The item becomes the campaign's own card, what was asked for folded above it (ai-and-chat.md, Reviewing in the chat).
    const campaign = card.getByRole("article", { name: "Spring sale" });
    await expect(campaign.getByText(/^Approved: 0 of 2$/)).toBeVisible();
    // Still true after confirming, so still said, with the way to settle it.
    await expect(card.getByText(/No social account is connected yet/)).toBeVisible();
    await expect(card.getByRole("link", { name: "Open Channels" })).toHaveAttribute("href", /\/channels$/);
    await campaign.getByRole("link", { name: "Open the campaign" }).click();
    await page.getByRole("link", { name: "Every task, on the plan" }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}\/plan$/);
    await expect(page.getByText("Three posts for the sale")).toBeVisible();
    // The plan holds what the card said: the direction at its top, the Designer's pictures on its line, read only now.
    await expect(page.getByRole("region", { name: "Direction", exact: true })).toContainText("Fresh and light: spring flowers and one clear offer.");
    await expect(page.getByRole("region", { name: "What was decided for 2. Designer" }).getByRole("list", { name: "Pictures" }).getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("region", { name: "Direction", exact: true }).getByRole("button")).toHaveCount(0);

    // The campaign's page shows its work (plans/17, fix 8): what waits for you, counted and listed, each row opening its review; its posts reach the calendar later.
    await page.getByRole("link", { name: "Back to the campaign" }).click();
    const work = page.getByRole("region", { name: "The work" });
    const waiting = work.getByRole("list", { name: "Waiting for you" }).getByRole("button", { name: /Three posts for the sale/ });
    await expect(waiting).toContainText("Needs review", { timeout: 45_000 });
    await expect(work.getByRole("group", { name: "Waiting for you" })).toContainText("1");
    await expect(work.getByRole("link", { name: "Every task, on the plan" })).toHaveAttribute("href", /\/campaigns\/[0-9a-f-]{36}\/plan$/);
    await expect(page.getByText("The posts made for this campaign reach your calendar once every task of it is approved.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("campaign-work.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("campaign-work-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await waiting.click();
    const draft = page.getByRole("dialog", { name: "The Social manager's draft" });
    await expect(draft).toBeVisible();
    // The draft shows the brief it was given: for the posts, the campaign's direction.
    await expect(draft.getByRole("region", { name: "What was decided" })).toContainText("Direction: Fresh and light: spring flowers and one clear offer.");
    await page.screenshot({ path: testInfo.outputPath("draft-brief.png") });
  });

  test("in Arabic, an English reply's card is laid out from the right; the menu names the Team chat, and the calendar says once that a plan is needed", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 97", "ar");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "شات الفريق", exact: true }).click();
    await page.getByRole("textbox", { name: "رسالة" }).fill(`Plan our spring sale ${proposal("Spring sale", "Fresh and light: spring flowers, one clear offer.", "Three posts for the sale", "A picture for each post", "The sale banner over spring flowers")}`);
    await page.getByRole("textbox", { name: "رسالة" }).press("Enter");
    const card = page.getByRole("region", { name: "شغل لفريقك" });
    await expect(card).toBeVisible();
    expect(await card.evaluate((element) => getComputedStyle(element).direction)).toBe("rtl");
    expect(await card.getByText("Fresh and light: spring flowers, one clear offer.").evaluate((element) => getComputedStyle(element).direction)).toBe("ltr");
    await page.screenshot({ path: testInfo.outputPath("card-english-in-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("card-english-in-ar-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });

    // No plan, and no post waiting for one: the general notice, once.
    await page.goto(`${page.url().split("?")[0]!}/calendar`);
    await expect(page.getByRole("link", { name: "اختار باقة" })).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("calendar-no-plan-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("calendar-no-plan-ar-phone.png"), fullPage: true });
  });

  test("the card with its direction and briefs, the draft's brief and the campaign's work, in Arabic", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 96", "ar");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "شات الفريق", exact: true }).click();
    await page.getByRole("textbox", { name: "رسالة" }).fill(`خطة لعرض الربيع ${proposal("عرض الربيع", "خفيف ومنعش: ورد الربيع وعرض واحد واضح.", "تلات بوستات للعرض", "صورة لكل بوست", "بانر العرض فوق ورد الربيع")}`);
    await page.getByRole("textbox", { name: "رسالة" }).press("Enter");
    const card = page.getByRole("region", { name: "شغل لفريقك" });
    const item = card.getByRole("list", { name: "الشغل، وكل جزء مين هيعمله" }).getByRole("listitem").first();
    await expect(item).toContainText("الاتجاه: خفيف ومنعش: ورد الربيع وعرض واحد واضح.");
    await expect(item.getByRole("list", { name: "الصور" }).getByRole("listitem")).toHaveText([/بانر العرض فوق ورد الربيع/]);
    await page.screenshot({ path: testInfo.outputPath("proposal-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("proposal-ar-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await card.getByRole("button", { name: "أكّد" }).click();
    await card.getByRole("article", { name: "عرض الربيع" }).getByRole("link", { name: "افتح الحملة" }).click();
    await page.getByRole("link", { name: "كل المهام، في الخطة" }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}\/plan$/);
    await expect(page.getByRole("region", { name: "الاتجاه", exact: true })).toContainText("خفيف ومنعش: ورد الربيع وعرض واحد واضح.");
    await expect(page.getByRole("list", { name: "الصور" }).getByRole("listitem")).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("plan-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("plan-ar-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.getByRole("link", { name: "ارجع للحملة" }).click();
    const work = page.getByRole("region", { name: "الشغل", exact: true });
    const waiting = work.getByRole("list", { name: "مستنياك" }).getByRole("button", { name: /تلات بوستات للعرض/ });
    await expect(waiting).toContainText("محتاجة مراجعة", { timeout: 45_000 });
    await page.screenshot({ path: testInfo.outputPath("campaign-work-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("campaign-work-ar-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await waiting.click();
    const draft = page.getByRole("dialog", { name: "مسودة مدير السوشيال ميديا" });
    await expect(draft.getByRole("region", { name: "اللي اتقرر" })).toContainText("الاتجاه: خفيف ومنعش: ورد الربيع وعرض واحد واضح.");
    await page.screenshot({ path: testInfo.outputPath("draft-brief-ar.png") });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("draft-brief-ar-phone.png") });
  });
});
