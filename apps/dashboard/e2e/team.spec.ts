import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("team roles (docs/features/team-roles.md)", () => {
  test("the team is a room; an owner talks to someone alone, about nothing in particular and about a campaign, sees their work and their history", async ({
    page,
  }, testInfo) => {
    // Nobody walks: the machine that runs this has no graphics card, and a moving room would take all of it for the length of this test. The moving room is the next test.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 60");
    // A campaign prepares the workspace, and is something to talk about.
    await startCampaign(page, "Winter launch for the gift sets");
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your team" })).toBeVisible();

    // Everyone is on the team from the start, and each has a name tag that is a button.
    const room = page.getByRole("region", { name: "The team room" });
    await expect(room.getByRole("button")).toHaveText(["Strategist", "Copywriter", "Social manager", "Designer", "Product designer", "Store manager", "Web designer"]);
    await page.screenshot({ path: testInfo.outputPath("room-still.png") });

    // Talking to one of them alone.
    await room.getByRole("button", { name: "Open the Copywriter", exact: true }).click();
    const person = page.getByRole("dialog", { name: "Copywriter", exact: true });
    await page.screenshot({ path: testInfo.outputPath("person.png") });
    await person.getByRole("button", { name: "Talk to the Copywriter" }).click();
    const talk = page.getByRole("dialog", { name: "Talk to the Copywriter" });
    await expect(talk.getByText(/Ask your Copywriter about pages/)).toBeVisible();
    await talk.getByRole("textbox", { name: "Your message" }).fill("What makes a good product page?");
    await talk.getByRole("button", { name: "Send" }).click();
    const log = talk.getByRole("log", { name: "The conversation" });
    // The simulated model repeats what it is asked.
    await expect(log.getByText("Test reply: What makes a good product page?")).toBeVisible();

    // About the campaign: a conversation of its own.
    await talk.getByRole("combobox", { name: "About" }).click();
    await page.getByRole("option", { name: "Winter launch for the gift sets" }).click();
    await expect(log.getByText("Test reply: What makes a good product page?")).toHaveCount(0);
    await talk.getByRole("textbox", { name: "Your message" }).fill("A headline for this one?");
    await talk.getByRole("textbox", { name: "Your message" }).press("Enter");
    await expect(log.getByText("Test reply: A headline for this one?")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("talk.png") });
    await page.keyboard.press("Escape");

    // Both conversations are kept.
    await page.reload();
    await room.getByRole("button", { name: "Open the Copywriter", exact: true }).click();
    await person.getByRole("button", { name: "Talk to the Copywriter" }).click();
    await expect(log.getByText("Test reply: What makes a good product page?")).toBeVisible();
    await page.keyboard.press("Escape");

    // Their work: nothing to review, and the whole history one step away.
    await room.getByRole("button", { name: "Open the Copywriter", exact: true }).click();
    await person.getByRole("button", { name: "See the Copywriter's work" }).click();
    await expect(page.getByRole("dialog", { name: "The Copywriter's work" }).getByText("Nothing to review right now.")).toBeVisible();
    await page.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Copywriter's work history" })).toBeVisible();
    await expect(page.getByText(/When a campaign's plan gives the Copywriter a task/)).toBeVisible();
    await page.getByRole("link", { name: "Back to your team" }).click();

    // Nobody is let go: the first window offers talking, the work and the history.
    await room.getByRole("button", { name: "Open the Designer", exact: true }).click();
    const designer = page.getByRole("dialog", { name: "Designer", exact: true });
    await expect(designer.getByRole("button", { name: "Talk to the Designer" })).toBeVisible();
    await expect(designer.getByRole("button", { name: /Let .* go|Hire/ })).toHaveCount(0);
    await designer.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Designer's work history" })).toBeVisible();
  });

  test("the people in the room walk, and each keeps their name tag", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 63");
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    const room = page.getByRole("region", { name: "The team room" });
    const tag = room.getByRole("button", { name: "Open the Strategist", exact: true });
    await expect(tag).toBeVisible();
    const places = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const box = await tag.boundingBox();
      places.add(`${Math.round(box!.x)}:${Math.round(box!.y)}`);
      await page.waitForTimeout(1000);
    }
    // The tag followed its person somewhere.
    expect(places.size).toBeGreaterThan(1);
    await expect(room.getByRole("button")).toHaveText(["Strategist", "Copywriter", "Social manager", "Designer", "Product designer", "Store manager", "Web designer"]);
    await page.screenshot({ path: testInfo.outputPath("room.png") });
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 61", "ar");
    await page.getByRole("link", { name: "فريقك", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "فريقك" })).toBeVisible();
    const room = page.getByRole("region", { name: "غرفة الفريق" });
    await room.getByRole("button", { name: "افتح المصمم", exact: true }).click();
    await expect(page.getByRole("button", { name: "تحدث إلى المصمم" })).toBeVisible();
    await expect(page.getByRole("link", { name: "عرض سجل العمل" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: testInfo.outputPath("team-ar.png") });
  });

  test("the product studio: a 3D model from words, a preview first that is not among the files, another with a note, the full model once approved, kept to Files and downloaded there", async ({ page }, testInfo) => {
    // Three waits on the worker: the preview, another preview, the full model.
    test.setTimeout(180_000);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 65");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Your team", exact: true }).click();
    await page.getByRole("region", { name: "The team room" }).getByRole("button", { name: "Open the Product designer", exact: true }).click();
    await page.getByRole("link", { name: "Open the product studio" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Product studio" })).toBeVisible();
    await expect(page.getByText("Nothing yet. Ask for product shots or a 3D model.")).toBeVisible();

    // Shots need a photo of the product.
    await page.getByRole("button", { name: "Ask the Product designer" }).click();
    await expect(page.getByText("Add at least one photo of the product.")).toBeVisible();
    await page.getByRole("radio", { name: "3D model" }).click();
    await expect(page.getByText(/4 photos work best, up to 6\./)).toBeVisible();
    await page.getByLabel("The product, in words").fill("A round glass candle jar with a cork lid");
    await page.screenshot({ path: testInfo.outputPath("studio-ask.png"), fullPage: true });
    await page.getByRole("button", { name: "Ask the Product designer" }).click();
    await expect(page.getByText(/^Asked\./)).toBeVisible();

    // The request is in the list, and its preview arrives by itself.
    const requests = page.getByRole("list", { name: "Your requests" });
    await requests.getByRole("button", { name: "Open 3D model: Preview ready" }).click({ timeout: 45_000 });
    const review = page.getByRole("dialog", { name: "The Product designer's draft" });
    await expect(review.getByText(/A quick preview to check the shape/)).toBeVisible();
    // The product alone, drawn from the words, is what the model is made from.
    await expect(review.getByRole("list", { name: "The product, as it is modelled" }).getByRole("listitem")).toHaveCount(1);
    // The model stands on its stage, with the moves as buttons; nothing is downloaded here.
    await expect(review.locator("canvas")).toBeVisible();
    await review.getByRole("button", { name: "Turn right" }).click();
    await review.getByRole("button", { name: "Closer" }).click();
    await expect(review.getByRole("button", { name: /Download/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath("studio-preview.png") });

    // Another preview, with a note of what to change.
    await review.getByRole("button", { name: "Try another preview" }).click();
    await review.getByLabel("What should change? (optional)").fill("The lid closed");
    await review.getByRole("button", { name: "Make another preview" }).click();
    await expect(review.getByText(/Preview 2/)).toBeVisible({ timeout: 45_000 });

    // Approving the preview makes the full model; approving that keeps it.
    await review.getByRole("button", { name: "Make the full model: 3D model" }).click();
    await expect(review.getByRole("button", { name: "Keep: 3D model" })).toBeVisible({ timeout: 45_000 });
    await expect(review.getByText(/The full model, with its textures\./)).toBeVisible();
    await review.getByRole("button", { name: "Keep: 3D model" }).click();
    await expect(review.getByText("Saved to Files. Download it from there, in the format you need.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(requests.getByRole("button", { name: "Open 3D model: Approved" })).toBeVisible();

    // Files has the full model and nothing else that was made on the way: to view, and to download in the format needed.
    await page.getByRole("link", { name: "Files", exact: true }).click();
    const rows = page.getByRole("main").getByRole("listitem");
    await expect(rows).toHaveCount(1);
    const row = rows.filter({ hasText: "3D model" });
    await row.getByRole("button", { name: /^Download / }).click();
    await expect(page.getByRole("menuitem")).toHaveCount(5);
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /^stl/i }).click();
    expect((await download).suggestedFilename()).toMatch(/\.stl$/);
    await row.getByRole("button", { name: /^View .* in 3D$/ }).click();
    await expect(page.getByRole("dialog").locator("canvas")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("files-model.png") });
  });

  test("the product studio works in Arabic, on a phone", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 64", "ar");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(page.url().replace(/\/w\/([0-9a-f-]{36}).*/, "/w/$1/team/product"));
    await expect(page.getByRole("heading", { level: 1, name: "استوديو المنتجات" })).toBeVisible();
    await page.getByRole("radio", { name: "نموذج ثلاثي الأبعاد" }).click();
    await expect(page.getByLabel("المنتج بالكلمات")).toBeVisible();
    await page.getByRole("button", { name: "اطلب من مصمم المنتجات" }).click();
    await expect(page.getByLabel("المنتج بالكلمات")).toHaveAttribute("aria-invalid", "true");
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.screenshot({ path: testInfo.outputPath("studio-ar.png"), fullPage: true });
  });
});
