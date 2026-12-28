import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { openCampaignChat, prepareWorkspace, signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A real picture drawn in the page, so thumbnails show something: the API reads the picture, not its name. */
async function picture(page: Page, name: string, colour: string) {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = fill;
    context.fillRect(0, 0, 640, 480);
    context.fillStyle = "#ffffff";
    context.fillRect(220, 140, 200, 200);
    return canvas.toDataURL("image/png").split(",")[1]!;
  }, colour);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

const expectLoaded = (image: Locator) =>
  expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

test.describe("campaigns and their chat (docs/features/ai-and-chat.md)", () => {
  test("New campaign opens the Team chat with the goal in the composer; nothing is created until the chat's card is confirmed (plans/17, fix 9)", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 46");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await page.getByRole("button", { name: "New campaign" }).click();
    const dialog = page.getByRole("dialog", { name: "Start a campaign" });
    // The window says where the goal goes; an empty one goes nowhere.
    await expect(dialog.getByText(/It opens in the Team chat, ready to send/)).toBeVisible();
    await dialog.getByRole("button", { name: "Open in the Team chat" }).click();
    await expect(dialog.getByText("Fill this in.")).toBeVisible();
    await dialog.getByLabel("The goal").fill("Spring launch for the gift sets");
    await page.screenshot({ path: testInfo.outputPath("new-campaign.png") });
    await dialog.getByRole("button", { name: "Open in the Team chat" }).click();

    // A new chat with the goal in its composer: the person reads it and sends it.
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\?goal=/);
    const box = page.getByRole("textbox", { name: "Message" });
    await expect(box).toHaveValue("I want to start a campaign. The goal: Spring launch for the gift sets");
    await expect(page.getByRole("heading", { name: "What can your team do for you?" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("goal-in-chat.png") });
    await box.press("Enter");
    // The simulated model repeats the message: the Team chat answered the goal, in a chat of its own.
    await expect(page.getByText("Test reply: I want to start a campaign. The goal: Spring launch for the gift sets")).toBeVisible();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\?c=[0-9a-f-]{36}$/);
    // Only a chat so far: a campaign exists once its card is confirmed (chats.spec.ts).
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await expect(page.getByText("No campaigns yet")).toBeVisible();
  });

  test("an owner prepares the workspace, opens a campaign, reads the reply as it is written, corrects the summary and deletes the campaign", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 40");
    // Until the workspace is prepared no campaign starts, and the page says what to do.
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await expect(page.getByText("Prepare this workspace first")).toBeVisible();
    await expect(page.getByRole("button", { name: "New campaign" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("not-prepared.png") });
    await page.getByRole("link", { name: "Dashboard", exact: true }).click();

    await startCampaign(page, "Spring launch for the gift sets");
    await expect(page.getByRole("heading", { level: 1, name: "Spring launch for the gift sets" })).toBeVisible();
    await expect(page.getByText("Credits used: 0")).toBeVisible();
    // Where its work stands: no plan yet, with the way to ask for one; its posts reach the calendar later.
    const work = page.getByRole("region", { name: "The work" });
    await expect(work.getByText("No plan yet")).toBeVisible();
    await expect(work.getByRole("link", { name: "Open the plan" })).toHaveAttribute("href", /\/campaigns\/[0-9a-f-]{36}\/plan$/);
    await expect(page.getByText("The posts made for this campaign reach your calendar once every task of it is approved.")).toBeVisible();
    // On a short screen and on a phone the page scrolls to its end: the shell keeps it as tall as the screen (seen 2026-12-26: cut off).
    const full = page.viewportSize()!;
    for (const size of [{ width: 1280, height: 420 }, { width: 390, height: 600 }]) {
      await page.setViewportSize(size);
      const last = page.getByRole("link", { name: "Open the calendar" });
      await page.mouse.move(size.width - 60, size.height - 40);
      // From the top: the page keeps the place the size before left it at.
      await page.mouse.wheel(0, -3_000);
      await expect(last).not.toBeInViewport();
      await page.mouse.wheel(0, 3_000);
      await expect(last).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize(full);
    // The campaign is talked about in its Team chat.
    await openCampaignChat(page);
    await expect(page.getByRole("heading", { name: "What can your team do for you?" })).toBeVisible();

    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("Ideas for spring");
    await box.press("Enter");
    // The simulated model replies "Test reply: <your message>", a word at a time.
    await expect(page.getByText("Test reply: Ideas for spring")).toBeVisible();
    // The reply says what it used.
    await expect(page.getByText(/^Credits used: [1-9]\d*$/)).toHaveCount(1);
    // In the side bar only the Team chat is current, not the Dashboard beside it.
    await expect(page.getByRole("link", { name: "Team chat", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Dashboard", exact: true })).not.toHaveAttribute("aria-current", "page");

    await box.fill("And for summer");
    await box.press("Enter");
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("campaign.png") });
    // Back on the campaign's page: what it used, and its summary.
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await page.getByRole("link", { name: /Spring launch for the gift sets/ }).click();
    await expect(page.getByText(/^Credits used: [1-9]\d*$/)).toBeVisible();

    // The working summary: empty while the chat is short, and the person can write or correct it.
    await page.getByRole("button", { name: "Summary" }).click();
    const summary = page.getByRole("dialog", { name: "Working summary" });
    await expect(summary.getByText(/No summary yet/)).toBeVisible();
    await summary.getByRole("button", { name: "Write one" }).click();
    await summary.getByRole("textbox", { name: "Summary" }).fill("Goal: sell the gift sets before spring.");
    await expect(summary.getByText("7 of 300 words")).toBeVisible();
    await summary.getByRole("button", { name: "Save summary" }).click();
    await expect(summary.getByRole("textbox")).toHaveCount(0);
    await expect(summary.getByText("Goal: sell the gift sets before spring.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("summary.png") });
    await summary.getByRole("button", { name: "Close" }).first().click();

    // The list has it, newest first, with what it used.
    await page.getByRole("link", { name: "All campaigns" }).click();
    await expect(page.getByRole("link", { name: /Spring launch for the gift sets/ })).toContainText(/Credits used: [1-9]/);
    await page.screenshot({ path: testInfo.outputPath("list.png") });
    await page.getByRole("link", { name: /Spring launch for the gift sets/ }).click();
    await page.getByRole("button", { name: "Delete campaign" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete campaign" }).click();
    await expect(page.getByText("No campaigns yet")).toBeVisible();
  });

  test("an owner rates a reply, then reports it with a note; the rating stays after a reload (docs/features/output-feedback.md)", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 42");
    await startCampaign(page, "Spring captions");
    await openCampaignChat(page);
    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("A caption for spring");
    await box.press("Enter");
    await expect(page.getByText("Test reply: A caption for spring")).toBeVisible();

    const good = page.getByRole("button", { name: "Good reply", exact: true });
    await good.click();
    await expect(good).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Report", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog.getByRole("combobox", { name: "What is wrong" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await dialog.getByRole("combobox", { name: "What is wrong" }).click();
    await page.getByRole("option", { name: "Off brand or off voice" }).click();
    await dialog.getByLabel("Notes (optional)").fill("Too formal for us.");
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Reported" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.reload();
    await expect(page.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Reported" }).click();
    await expect(page.getByRole("dialog").getByLabel("Notes (optional)")).toHaveValue(
      "Too formal for us.",
    );
  });

  test("an owner adds pictures from the library and by upload, sends them, and reuses one later (files-and-storage.md, Pictures in chat and the library)", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 43");
    await startCampaign(page, "Product photos");
    await openCampaignChat(page);
    await page.getByRole("button", { name: "Add pictures" }).click();
    const dialog = page.getByRole("dialog", { name: "Add pictures" });
    await expect(dialog.getByText("This workspace has no pictures yet.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Add pictures" })).toBeDisabled();

    // Uploaded here: saved to the workspace's files, and already chosen.
    await dialog
      .locator('input[type="file"]')
      .setInputFiles([await picture(page, "tote.png", "#2563eb"), await picture(page, "mug.png", "#f59e0b")]);
    const tote = dialog.getByRole("checkbox", { name: "tote.png" });
    await expect(tote).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("2 of 4 chosen")).toBeVisible();
    await expectLoaded(tote.locator("img"));
    await page.screenshot({ path: testInfo.outputPath("library.png") });

    // One click takes a picture out again.
    await dialog.getByRole("checkbox", { name: "mug.png" }).click();
    await dialog.getByRole("button", { name: "Add 1 picture" }).click();
    await expect(dialog).toBeHidden();

    const added = page.getByRole("list", { name: "Pictures with this message" });
    await expect(added.getByRole("link", { name: "Open tote.png" })).toBeVisible();
    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("What do you see");
    await page.screenshot({ path: testInfo.outputPath("composer.png") });
    await box.press("Enter");
    await expect(page.getByText(/^Test reply: What do you see/)).toBeVisible();
    // The message keeps its picture, read through the API.
    await expectLoaded(page.getByRole("link", { name: "Open tote.png" }).locator("img"));
    await expect(added).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("sent.png") });

    // Later: the same file is in the library, to use again; one already added is not offered twice.
    await page.getByRole("button", { name: "Add pictures" }).click();
    await dialog.getByRole("searchbox", { name: "Search by name" }).fill("mug");
    await expect(dialog.getByRole("checkbox", { name: "tote.png" })).toHaveCount(0);
    await dialog.getByRole("checkbox", { name: "mug.png" }).click();
    await dialog.getByRole("button", { name: "Add 1 picture" }).click();
    await page.getByRole("button", { name: "Add pictures" }).click();
    await expect(dialog.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-disabled", "true");
    await expect(dialog.getByText("Already added.")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Remove mug.png" }).click();
    await expect(page.getByRole("button", { name: "Remove mug.png" })).toHaveCount(0);

    // The pictures are files like any other: on the Files page, and gone from the message once deleted there.
    await page.getByRole("link", { name: "Files", exact: true }).click();
    await page.getByRole("button", { name: "Remove tote.png" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("button", { name: "Remove tote.png" })).toHaveCount(0);
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await page.getByRole("link", { name: /Product photos/ }).click();
    await openCampaignChat(page);
    await expect(page.getByRole("img", { name: "Picture removed" })).toBeVisible();
  });

  test("pictures work in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 44", "ar");
    await startCampaign(page, "صور المنتجات", "ar");
    await openCampaignChat(page, "ar");
    await page.getByRole("button", { name: "ضيف صور" }).click();
    const dialog = page.getByRole("dialog", { name: "ضيف صور" });
    await dialog.locator('input[type="file"]').setInputFiles(await picture(page, "tote.png", "#2563eb"));
    await expect(dialog.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("اخترت 1 من 4")).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("library-ar.png") });
    await dialog.getByRole("button", { name: "ضيف صورة واحدة" }).click();
    await expect(page.getByRole("list", { name: "الصور اللي مع الرسالة دي" })).toBeVisible();
    const box = page.getByRole("textbox", { name: "رسالة" });
    await box.fill("ماذا ترى");
    await box.press("Enter");
    await expect(page.getByText(/^Test reply: ماذا ترى/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("sent-ar.png") });
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 41", "ar");
    await startCampaign(page, "حملة الربيع", "ar");
    await expect(page.getByRole("heading", { level: 1, name: "حملة الربيع" })).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("campaign-ar.png") });
    await openCampaignChat(page, "ar");
    const box = page.getByRole("textbox", { name: "رسالة" });
    await box.fill("أفكار للربيع");
    await box.press("Enter");
    await expect(page.getByText("Test reply: أفكار للربيع")).toBeVisible();
    const good = page.getByRole("button", { name: "رد كويس" });
    await good.click();
    await expect(good).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "بلّغ" }).click();
    await expect(page.getByRole("dialog").getByRole("combobox", { name: "إيه الغلط" })).toBeVisible();
  });
});

test.describe("the chat keeps its newest writing in view (docs/features/ai-and-chat.md)", () => {
  /** Elements that are scrolled although they are not meant to scroll: the page or its frame pushed away from its place. */
  const pushed = (page: Page) =>
    page.evaluate(() =>
      [document.scrollingElement as Element, ...document.querySelectorAll("body *")]
        .filter((el) => el.scrollTop > 0 && (el === document.scrollingElement || !["auto", "scroll"].includes(getComputedStyle(el).overflowY)))
        .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 80)),
    );

  for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 800 }]) {
    test(`a long conversation follows the reply to its end and never pushes the page (${String(size.width)}px)`, async ({ page }, testInfo) => {
      // Signed up and led to the chat at the usual width (the journeys use the side menu and its search, which a phone folds away), then sized: the chat is what this looks at.
      await signUpAndVerify(page, uniqueEmail(testInfo, `owner-${String(size.width)}`), "Test Business 45");
      await startCampaign(page, "Spring launch for the gift sets");
      await openCampaignChat(page);
      await page.setViewportSize(size);
      const box = page.getByRole("textbox", { name: "Message" });
      // The simulated model repeats the message a word at a time: a reply several screens long.
      const lines = Array.from({ length: 60 }, (_, index) => `Point ${String(index + 1)} of the plan`);
      await box.fill(lines.join("\n\n"));
      await box.press("Enter");
      // While it is written, and once it ends, its last words are in view without anyone scrolling.
      await expect(page.getByText("Point 30 of the plan").last()).toBeInViewport({ timeout: 30_000 });
      await expect(page.getByText(/^Credits used: [1-9]\d*$/).last()).toBeInViewport({ timeout: 30_000 });
      await expect(page.getByText("Point 60 of the plan").last()).toBeInViewport();
      // Only the conversation scrolled: the page and its frame are where they were, and the composer is still on screen.
      if (size.width >= 1024) expect(await pushed(page)).toEqual([]);
      // The page itself is no taller than the window: there is no empty space to scroll into under the chat.
      expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
      await expect(box).toBeInViewport();
      await page.screenshot({ path: testInfo.outputPath("long-chat.png") });

      // Scrolled up to read, the person is left there when more arrives.
      const first = page.getByText("Point 1 of the plan").first();
      await first.scrollIntoViewIfNeeded();
      await box.fill("One more thing");
      await box.press("Enter");
      // Sending goes back to the end.
      await expect(page.getByText("Test reply: One more thing")).toBeInViewport({ timeout: 30_000 });
      if (size.width >= 1024) expect(await pushed(page)).toEqual([]);
    });
  }
});
