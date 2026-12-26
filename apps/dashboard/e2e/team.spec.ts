import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A picture file made in the page: a plain ground with a white square, so each is a different file. */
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

test.describe("team roles (docs/features/team-roles.md)", () => {
  test("the team is a room; an owner sees each role's work and history, and switches its auto-approve", async ({
    page,
  }, testInfo) => {
    // Nobody walks: the machine that runs this has no graphics card, and a moving room would take all of it for the length of this test. The moving room is the next test.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 60");
    // A campaign prepares the workspace, and is something to talk about.
    await startCampaign(page, "Winter launch for the gift sets");
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your team" })).toBeVisible();

    // Everyone is on the team from the start, and each has a name tag that is a button. The Team chat is not in the room: its place is the chat (team-roles.md).
    const room = page.getByRole("region", { name: "The team room" });
    await expect(room.getByRole("button")).toHaveText(["Social manager", "Designer", "Videographer", "Product designer", "Store manager", "Web designer"]);
    await page.screenshot({ path: testInfo.outputPath("room-still.png") });

    // Their work: nothing to review, and the whole history one step away.
    const person = page.getByRole("dialog", { name: "Web designer", exact: true });
    await room.getByRole("button", { name: "Open the Web designer", exact: true }).click();
    await person.getByRole("button", { name: "See the Web designer's work" }).click();
    await expect(page.getByRole("dialog", { name: "The Web designer's work" }).getByText("Nothing to review right now.")).toBeVisible();
    await page.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Web designer's work history" })).toBeVisible();
    await expect(page.getByText(/Ask for what you need in the Team chat: when the Web designer is given a task/)).toBeVisible();
    await page.getByRole("link", { name: "Back to your team" }).click();

    // Nobody is let go: the first window offers the work, the history and auto-approve.
    await room.getByRole("button", { name: "Open the Designer", exact: true }).click();
    const designer = page.getByRole("dialog", { name: "Designer", exact: true });
    await expect(designer.getByRole("button", { name: "See the Designer's work" })).toBeVisible();
    await expect(designer.getByRole("switch", { name: "Approve drafts by itself" })).toBeVisible();
    await expect(designer.getByRole("button", { name: /Let .* go|Hire/ })).toHaveCount(0);
    await designer.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Designer's work history" })).toBeVisible();
  });

  test("the people in the room walk, and each keeps their name tag", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 63");
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    const room = page.getByRole("region", { name: "The team room" });
    const tag = room.getByRole("button", { name: "Open the Web designer", exact: true });
    await expect(tag).toBeVisible();
    const places = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const box = await tag.boundingBox();
      places.add(`${Math.round(box!.x)}:${Math.round(box!.y)}`);
      await page.waitForTimeout(1000);
    }
    // The tag followed its person somewhere.
    expect(places.size).toBeGreaterThan(1);
    await expect(room.getByRole("button")).toHaveText(["Social manager", "Designer", "Videographer", "Product designer", "Store manager", "Web designer"]);
    await page.screenshot({ path: testInfo.outputPath("room.png") });
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 61", "ar");
    await page.getByRole("link", { name: "فريقك", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "فريقك" })).toBeVisible();
    const room = page.getByRole("region", { name: "غرفة الفريق" });
    await room.getByRole("button", { name: "افتح المصمم", exact: true }).click();
    await expect(page.getByRole("button", { name: "شوف شغل المصمم" })).toBeVisible();
    await expect(page.getByRole("link", { name: "شوف سجل الشغل" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: testInfo.outputPath("team-ar.png") });
  });

  test("the Product designer is asked from the chat; its work shows in Tasks (plan 15)", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 65");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Team chat", exact: true }).click();
    // A product is never made up (team-roles.md): the 3D model starts from a photo of it sent in this chat, which the proposal names.
    await page.getByRole("button", { name: "Add pictures", exact: true }).click();
    const library = page.getByRole("dialog", { name: "Add pictures" });
    const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && /\/files$/.test(new URL(response.url()).pathname));
    await library.locator('input[type="file"]').setInputFiles(await picture(page, "jar.png", "#b45309"));
    const photo = ((await (await uploaded).json()) as { data: { id: string } }).data.id;
    await expect(library.getByRole("checkbox", { name: "jar.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "Add 1 picture" }).click();
    // The simulated model repeats the message, so a message holding a block comes back with it.
    await page.getByRole("textbox", { name: "Message" }).fill(`A 3D model of our jar \`\`\`proposal product_work {"make": "model3d", "fileIds": ["${photo}"], "note": "A round glass candle jar with a cork lid"} \`\`\``);
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    // One card for the work, its item handed to the Product designer.
    const card = page.getByRole("region", { name: "Work for your team" });
    await expect(card.getByRole("list", { name: "The work, by who does it" }).getByRole("listitem").first()).toContainText("Product designer");
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card.getByText("With your team")).toBeVisible();
    // Its card is in the chat now; Tasks has the same work.
    await expect(card.getByRole("article")).toBeVisible();
    await page.getByRole("link", { name: "Tasks", exact: false }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
    await expect(page.getByText("A round glass candle jar with a cork lid")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("tasks.png"), fullPage: true });
  });

  for (const locale of ["en", "ar"] as const) {
    const words = {
      en: { chat: "Team chat", add: "Add pictures", addOne: "Add 1 picture", message: "Message", card: "Work for your team", change: "Change: Videographer, A short video", sound: "Sound: Light music · No voiceover", voiceover: "Voiceover", language: "Egyptian Arabic", script: "What the voice says (optional)", save: "Save", after: "Sound: Light music · Voiceover in Egyptian Arabic", says: "The voice says:" },
      ar: { chat: "شات الفريق", add: "ضيف صور", addOne: "ضيف صورة واحدة", message: "رسالة", card: "شغل لفريقك", change: "غيّر: مصوّر الفيديو، فيديو قصير", sound: "الصوت: موسيقى خفيفة · من غير تعليق صوتي", voiceover: "تعليق صوتي", language: "العربي المصري", script: "الصوت هيقول إيه (اختياري)", save: "احفظ", after: "الصوت: موسيقى خفيفة · تعليق صوتي بـالعربي المصري", says: "الصوت بيقول:" },
    }[locale];
    test(`a video's sound is on its card in the chat, and changed there before confirming (${locale}; docs/features/videos.md, Sound)`, async ({ page }, testInfo) => {
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), locale === "ar" ? "Test Business 70" : "Test Business 69", locale);
      await prepareWorkspace(page);
      await page.getByRole("link", { name: words.chat, exact: true }).click();
      // A video starts from a picture sent in this chat, which the proposal names.
      await page.getByRole("button", { name: words.add, exact: true }).click();
      const library = page.getByRole("dialog", { name: words.add });
      const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && /\/files$/.test(new URL(response.url()).pathname));
      await library.locator('input[type="file"]').setInputFiles(await picture(page, "mug.png", "#f59e0b"));
      const photo = ((await (await uploaded).json()) as { data: { id: string } }).data.id;
      await expect(library.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
      await library.getByRole("button", { name: words.addOne }).click();
      // The simulated model repeats the message, so a message holding a block comes back with it. It says nothing of sound.
      await page.getByRole("textbox", { name: words.message }).fill(`A video of the mug \`\`\`proposal video_work {"shape": "tall", "scenes": [{"kind": "picture", "fileId": "${photo}", "line": "Steam rises"}]} \`\`\``);
      await page.getByRole("textbox", { name: words.message }).press("Enter");
      const card = page.getByRole("region", { name: words.card });
      // Light music unless it says otherwise, and no voiceover: said on the card before anything is made.
      await expect(card.getByText(words.sound)).toBeVisible();
      await card.getByRole("button", { name: words.change }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("switch", { name: words.voiceover }).click();
      await expect(dialog.getByRole("radio", { name: words.language })).toBeChecked();
      await dialog.getByLabel(words.script).fill("هدية الشتا جاهزة.");
      await page.screenshot({ path: testInfo.outputPath(`video-card-sound-${locale}.png`) });
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog).toBeHidden();
      await expect(card.getByText(words.after)).toBeVisible();
      await expect(card.getByText(words.says).locator("..")).toContainText("هدية الشتا جاهزة.");
      await page.screenshot({ path: testInfo.outputPath(`video-card-${locale}.png`) });
    });
  }

  test("the Videographer is asked in its studio with a storyboard: pictures and a product scene, mixed; its sound is chosen with it, and changed alone on the draft; the draft says what was decided and is approved (docs/features/videos.md)", async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    // Nobody walks in the room on the way: see the first test.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 66");
    // The team works from the brief: without it the task would wait.
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await page.getByRole("region", { name: "The team room" }).getByRole("button", { name: "Open the Videographer", exact: true }).click();
    await page.getByRole("dialog", { name: "Videographer", exact: true }).getByRole("link", { name: "Open the video studio" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Video studio" })).toBeVisible();

    // A video is never made from nothing.
    const ask = page.getByRole("button", { name: "Ask the Videographer" });
    await ask.click();
    await expect(page.getByText("Add at least one scene. A video always starts from a picture or a photo of the product.")).toBeVisible();

    // Two pictures, uploaded without leaving the page: each is a scene, put in the video's order.
    const library = page.getByRole("dialog", { name: "Add pictures" });
    await page.getByRole("button", { name: "Add pictures", exact: true }).click();
    await library.locator('input[type="file"]').setInputFiles([await picture(page, "tote.png", "#2563eb"), await picture(page, "mug.png", "#f59e0b")]);
    await expect(library.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await expect(library.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "Add 2 pictures" }).click();
    await expect(page.getByText("Your video will be 10 seconds long.")).toBeVisible();
    // A video has light music unless it says otherwise, and no voiceover.
    await expect(page.getByRole("switch", { name: "Light music" })).toBeChecked();
    await expect(page.getByRole("switch", { name: "Voiceover" })).not.toBeChecked();
    await page.getByRole("button", { name: "Move scene 2 earlier" }).click();
    // One scene is opened at a time, to say what happens in it.
    await page.getByRole("button", { name: "Edit scene 1" }).click();
    const first = page.getByRole("group", { name: "A picture brought to life (1)" });
    await first.getByLabel("What happens (optional)").fill("Steam rises from the mug");
    await first.getByRole("button", { name: "Done" }).click();

    // A product scene beside them: it opens to take the product's photo, a scene example and its setting.
    await page.getByRole("button", { name: "Add a product scene" }).click();
    const scene = page.getByRole("group", { name: "The product in a scene (3)" });
    await expect(scene.getByText("Use photos of the product itself. It is shown exactly as your photos show it, never made up, and with no people in the video.")).toBeVisible();
    // With no photo of the product there is no product scene.
    await ask.click();
    await expect(page.getByText("A product scene has no photo of the product. Add one, or remove the scene.").first()).toBeVisible();
    await scene.getByRole("button", { name: "Add photos", exact: true }).click();
    await library.locator('input[type="file"]').setInputFiles([await picture(page, "candle.png", "#b45309")]);
    await expect(library.getByRole("checkbox", { name: "candle.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "Add 1 picture" }).click();
    await expect(scene.getByRole("list", { name: "Photos chosen: 1" }).getByRole("listitem")).toHaveCount(1);
    await scene.getByRole("button", { name: "Add an example", exact: true }).click();
    await library.locator('input[type="file"]').setInputFiles([await picture(page, "counter.png", "#e7e5e4")]);
    await expect(library.getByRole("checkbox", { name: "counter.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "Add 1 picture" }).click();
    await scene.getByLabel("The setting (optional)").fill("On a marble counter, morning light");
    await page.screenshot({ path: testInfo.outputPath("video-studio-scene.png"), fullPage: true });
    await scene.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("Your video will be 15 seconds long.")).toBeVisible();

    // What holds for the whole video: its shape, whether it loops, a note.
    await page.getByRole("radio", { name: /^Square/ }).click();
    await page.getByRole("switch", { name: "A loop" }).click();
    await page.getByRole("textbox", { name: "For the whole video (optional)" }).fill("Slow and calm");
    // Its sound: a loop starts with no music, since it plays muted where it is shown; the person turns it back on and says its mood.
    const music = page.getByRole("switch", { name: "Light music" });
    await expect(music).not.toBeChecked();
    await music.click();
    await page.getByLabel("The music's mood (optional)").fill("Calm and warm, soft piano");
    // A voiceover in English, in the person's own words: no longer than the video can hold.
    await page.getByRole("switch", { name: "Voiceover" }).click();
    await page.getByRole("radio", { name: "English" }).click();
    const script = page.getByLabel("What the voice says (optional)");
    await expect(script).toHaveAccessibleDescription(/Up to 195 characters for a video of 15 seconds\./);
    await script.fill("x".repeat(196));
    await expect(page.getByText("That is 196 characters. This video holds up to 195: shorten it, or add a scene.")).toBeVisible();
    await script.fill("Our winter gift set is ready. Order yours today.");
    await page.screenshot({ path: testInfo.outputPath("video-studio.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("video-studio-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await ask.click();
    await expect(page.getByText("Asked. It is in your videos, and opens for review when it is ready.")).toBeVisible();

    // Queued, working, then ready: the list follows the worker by itself.
    const videos = page.getByRole("list", { name: "Your videos" });
    await expect(videos.getByRole("button")).toHaveCount(1);
    await expect(videos.getByRole("button", { name: "Open Video: Needs review" })).toBeVisible({ timeout: 60_000 });
    await videos.getByRole("button", { name: "Open Video: Needs review" }).click();
    const draft = page.getByRole("dialog", { name: "The Videographer's draft" });
    // The simulated provider's file is not a video a browser plays: the player, or its word that it cannot be played here.
    await expect(draft.getByLabel("The video").or(draft.getByText("The video can't be played here. It may no longer be in your files."))).toBeVisible();
    // The draft shows the storyboard it was given, scene by scene, and what was written for each.
    const decided = draft.getByRole("region", { name: "What was decided" });
    if ((await decided.getByRole("button", { name: "What was decided" }).getAttribute("aria-expanded")) === "false") await decided.getByRole("button", { name: "What was decided" }).click();
    await expect(decided).toContainText("Square · Scenes: 3 · Loops");
    await expect(decided).toContainText("Sound: Light music · Voiceover in English");
    await expect(decided).toContainText("Music's mood: Calm and warm, soft piano");
    // The sound it was made with, and the words the voice says, are shown with the video.
    await expect(draft.getByText("Light music (Calm and warm, soft piano) · Voiceover in English")).toBeVisible();
    await expect(draft.getByText("Our winter gift set is ready. Order yours today.").last()).toBeVisible();
    await expect(decided.getByRole("list", { name: "Scenes" }).locator("> li")).toHaveCount(3);
    await expect(decided).toContainText("A picture brought to life: Steam rises from the mug");
    await expect(decided).toContainText("The product in a scene: On a marble counter, morning light");
    // What was said for the whole video is the ask's own text, under its name.
    await expect(draft.getByText("Slow and calm")).toBeVisible();
    await expect(draft.getByRole("list", { name: "What each scene shows, and what moves" }).getByRole("listitem")).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath("video-review.png") });

    // The sound alone is changed on the video as it is: no clip is made again.
    await draft.getByRole("button", { name: "Change the sound: Video" }).click();
    const sound = page.getByRole("dialog", { name: "Change the sound" });
    await expect(sound.getByText("The video itself stays as it is. Only its sound is made again, and only that uses credits.")).toBeVisible();
    await expect(sound.getByRole("switch", { name: "Voiceover" })).toBeChecked();
    await sound.getByRole("switch", { name: "Light music" }).click();
    await page.screenshot({ path: testInfo.outputPath("video-sound-change.png") });
    await sound.getByRole("button", { name: "Make the sound again" }).click();
    await expect(sound).toBeHidden();
    await expect(draft.getByText("No music · Voiceover in English").last()).toBeVisible({ timeout: 60_000 });
    await expect(draft.getByRole("button", { name: "Approve: Video" })).toBeVisible({ timeout: 60_000 });

    await draft.getByRole("button", { name: "Approve: Video" }).click();
    await expect(draft.getByText("Approved", { exact: true })).toBeVisible();
    await expect(draft.getByText("Saved to Files.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(videos.getByRole("button", { name: "Open Video: Approved" })).toBeVisible();
  });

  for (const locale of ["en", "ar"] as const) {
    const words = {
      en: {
        add: "Add pictures", addOne: "Add 1 picture", logo: "Your logo", noLogo: "Your brand kit has no logo yet. It will be left off.", end: "An end card", line: "A line of your own", number: "WhatsApp number", noNumber: "Your store has no WhatsApp number for orders, and your business details have none.",
        before: "Your video will be 5 seconds long.", after: "Your video will be 8 seconds long.", ask: "Ask the Videographer", videos: "Your videos", open: "Open Video: Needs review", draft: "The Videographer's draft", decided: "What was decided",
        on: "On the video: Your logo · An end card with:", said: "A line of your own: Order today", leftOff: "Left off this draft", why: "Logo. Your brand kit has no logo yet.",
        chat: "Team chat", message: "Message", card: "Work for your team", change: "Change: Videographer, A short video", save: "Save", cardAfter: "On the video: No logo · An end card with:",
      },
      ar: {
        add: "ضيف صور", addOne: "ضيف صورة واحدة", logo: "اللوجو بتاعك", noLogo: "لسه مفيش لوجو في علامتك. مش هيتحط.", end: "كارت في الآخر", line: "سطر من عندك", number: "رقم الواتساب", noNumber: "متجرك مفيهوش رقم واتساب للطلبات، وبيانات نشاطك كمان مفيهاش.",
        before: "مدة الفيديو هتبقى 5 ثانية.", after: "مدة الفيديو هتبقى 8 ثانية.", ask: "اطلب من مصوّر الفيديو", videos: "فيديوهاتك", open: "افتح فيديو: محتاجة مراجعة", draft: "مسودة مصوّر الفيديو", decided: "اللي اتقرر",
        on: "على الفيديو: اللوجو بتاعك · كارت في الآخر عليه:", said: "سطر من عندك: Order today", leftOff: "ما اتحطش على النسخة دي", why: "اللوجو. لسه مفيش لوجو في علامتك.",
        chat: "شات الفريق", message: "رسالة", card: "شغل لفريقك", change: "غيّر: مصوّر الفيديو، فيديو قصير", save: "احفظ", cardAfter: "على الفيديو: من غير لوجو · كارت في الآخر عليه:",
      },
    }[locale];
    test(`what goes on a video is chosen in the studio and on the chat's card, and its draft says what was left off (${locale}; docs/features/videos.md, What goes on a video)`, async ({ page }, testInfo) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), locale === "ar" ? "Test Business 72" : "Test Business 71", locale);
      await prepareWorkspace(page);
      const workspace = page.url().replace(/(\/w\/[0-9a-f-]{36}).*$/, "$1");
      await page.goto(`${workspace}/team/video`);
      await page.getByRole("button", { name: words.add, exact: true }).click();
      const library = page.getByRole("dialog", { name: words.add });
      const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && /\/files$/.test(new URL(response.url()).pathname));
      await library.locator('input[type="file"]').setInputFiles(await picture(page, "mug.png", "#f59e0b"));
      const photo = ((await (await uploaded).json()) as { data: { id: string } }).data.id;
      await expect(library.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
      await library.getByRole("button", { name: words.addOne }).click();
      await expect(page.getByText(words.before)).toBeVisible();

      // The logo is on from the start. This business has none yet: said before asking, never made up.
      await expect(page.getByRole("switch", { name: words.logo })).toBeChecked();
      await expect(page.getByText(words.noLogo)).toBeVisible();
      // An end card with a line of the person's own; what the business does not have cannot be chosen, and says why.
      await page.getByRole("switch", { name: words.end }).click();
      await expect(page.getByRole("checkbox", { name: words.number })).toBeDisabled();
      await expect(page.getByRole("checkbox", { name: words.number })).toHaveAccessibleDescription(words.noNumber);
      await page.getByRole("checkbox", { name: words.line }).click();
      await page.getByRole("textbox", { name: words.line }).fill("Order today");
      // The card is counted in the video's length.
      await expect(page.getByText(words.after)).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`video-on-studio-${locale}.png`), fullPage: true });
      await page.getByRole("button", { name: words.ask, exact: true }).click();

      const videos = page.getByRole("list", { name: words.videos });
      await expect(videos.getByRole("button", { name: words.open })).toBeVisible({ timeout: 60_000 });
      await videos.getByRole("button", { name: words.open }).click();
      const draft = page.getByRole("dialog", { name: words.draft });
      const decided = draft.getByRole("region", { name: words.decided });
      if ((await decided.getByRole("button", { name: words.decided }).getAttribute("aria-expanded")) === "false") await decided.getByRole("button", { name: words.decided }).click();
      await expect(decided).toContainText(words.on);
      await expect(decided).toContainText(words.said);
      // What was chosen and is not on it, with why.
      const leftOff = draft.getByRole("status").filter({ hasText: words.leftOff });
      await expect(leftOff).toContainText(words.why);
      await page.screenshot({ path: testInfo.outputPath(`video-on-review-${locale}.png`) });
      await page.keyboard.press("Escape");

      // The Team chat decides the same on its card, shown before confirming and changed there.
      await page.getByRole("link", { name: words.chat, exact: true }).click();
      // A proposal names only pictures sent in this chat: the one already in the files is sent here.
      await page.getByRole("button", { name: words.add, exact: true }).click();
      const files = page.getByRole("dialog", { name: words.add });
      await files.getByRole("checkbox", { name: "mug.png" }).click();
      await expect(files.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
      await files.getByRole("button", { name: words.addOne }).click();
      await page.getByRole("textbox", { name: words.message }).fill(`A video of the mug \`\`\`proposal video_work {"shape": "tall", "scenes": [{"kind": "picture", "fileId": "${photo}", "line": "Steam rises"}], "on": {"logo": true, "end": {"on": true, "items": ["text"], "text": "Order today"}}} \`\`\``);
      await page.getByRole("textbox", { name: words.message }).press("Enter");
      const card = page.getByRole("region", { name: words.card });
      await expect(card).toContainText(words.on);
      await expect(card).toContainText(words.said);
      await card.getByRole("button", { name: words.change }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("switch", { name: words.end })).toBeChecked();
      await dialog.getByRole("switch", { name: words.logo }).click();
      await page.screenshot({ path: testInfo.outputPath(`video-on-card-edit-${locale}.png`), fullPage: true });
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog).toBeHidden();
      await expect(card).toContainText(words.cardAfter);
      await page.screenshot({ path: testInfo.outputPath(`video-on-card-${locale}.png`) });
    });
  }

  test("the storyboard editor in Arabic: a picture scene is added and asked for", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 68", "ar");
    await prepareWorkspace(page);
    await page.goto(`${page.url().replace(/(\/w\/[0-9a-f-]{36}).*$/, "$1")}/team/video`);
    await page.getByRole("button", { name: "ضيف صور", exact: true }).click();
    const library = page.getByRole("dialog").last();
    await library.locator('input[type="file"]').setInputFiles([await picture(page, "tote.png", "#2563eb")]);
    await expect(library.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "ضيف صورة واحدة" }).click();
    await expect(page.getByRole("button", { name: "عدّل المشهد 1" })).toBeVisible();
    await page.getByRole("button", { name: "ضيف مشهد للمنتج" }).click();
    await expect(page.getByText("في مشهد للمنتج من غير صورة للمنتج. ضيف صورة، أو شيل المشهد.").or(page.getByRole("group", { name: /المنتج في مشهد/ })).first()).toBeVisible();
    await page.getByRole("switch", { name: "فيديو بيتكرر" }).click();
    await page.screenshot({ path: testInfo.outputPath("video-studio-ar.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("video-studio-ar-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: "شيل المشهد 2" }).click();
    await page.getByRole("button", { name: "اطلب من مصوّر الفيديو", exact: true }).click();
    await expect(page.getByText("الطلب اتبعت. هتلاقيه في فيديوهاتك، وهيتفتح للمراجعة لما يجهز.")).toBeVisible();
    await expect(page.getByRole("list", { name: "فيديوهاتك" }).getByRole("button")).toHaveCount(1);
  });

  test("the video studio works in Arabic", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 67", "ar");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "فريقك", exact: true }).click();
    await page.getByRole("region", { name: "غرفة الفريق" }).getByRole("button", { name: "افتح مصوّر الفيديو", exact: true }).click();
    await page.getByRole("link", { name: "افتح استوديو الفيديو" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "استوديو الفيديو" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.getByRole("button", { name: "ضيف صور", exact: true }).click();
    const library = page.getByRole("dialog", { name: "ضيف صور" });
    await library.locator('input[type="file"]').setInputFiles(await picture(page, "tote.png", "#2563eb"));
    await expect(library.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "ضيف صورة واحدة" }).click();
    await expect(page.getByText("مدة الفيديو هتبقى 5 ثانية.")).toBeVisible();
    // Its sound: music on from the start, and a voiceover in Egyptian Arabic that the team writes when no words are given.
    await expect(page.getByRole("switch", { name: "موسيقى خفيفة" })).toBeChecked();
    await page.getByRole("switch", { name: "تعليق صوتي" }).click();
    await expect(page.getByRole("radio", { name: "العربي المصري" })).toBeChecked();
    await expect(page.getByLabel("الصوت هيقول إيه (اختياري)")).toHaveAccessibleDescription(/لحد 65 حرف لفيديو مدته 5 ثانية\./);
    await page.getByLabel("الصوت هيقول إيه (اختياري)").fill("هدية الشتا جاهزة. اطلبها النهارده.");
    await page.screenshot({ path: testInfo.outputPath("video-studio-ar.png"), fullPage: true });
    await page.getByRole("button", { name: "اطلب من مصوّر الفيديو" }).click();
    await expect(page.getByText("الطلب اتبعت. هتلاقيه في فيديوهاتك، وهيتفتح للمراجعة لما يجهز.")).toBeVisible();

    const videos = page.getByRole("list", { name: "فيديوهاتك" });
    await expect(videos.getByRole("button", { name: "افتح فيديو: محتاجة مراجعة" })).toBeVisible({ timeout: 45_000 });
    await videos.getByRole("button", { name: "افتح فيديو: محتاجة مراجعة" }).click();
    const draft = page.getByRole("dialog", { name: "مسودة مصوّر الفيديو" });
    await expect(draft.getByRole("list", { name: "الحركة في كل لقطة" }).getByRole("listitem")).toHaveCount(1);
    await expect(draft.getByText("صوت الفيديو")).toBeVisible();
    await expect(draft.getByText("موسيقى خفيفة").last()).toBeVisible();
    await expect(draft.getByText("هدية الشتا جاهزة. اطلبها النهارده.").last()).toBeVisible();
    await expect(draft.getByRole("button", { name: "غيّر الصوت: فيديو" })).toBeVisible();
    await draft.getByRole("button", { name: "وافق: فيديو" }).click();
    await expect(draft.getByText("اتحفظ في الملفات.")).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("video-review-ar.png") });
  });
});
