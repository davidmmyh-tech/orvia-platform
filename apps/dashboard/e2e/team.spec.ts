import { expect, test } from "./test";
import { signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("team roles (docs/features/team-roles.md)", () => {
  test("the team is a room; an owner talks to someone alone, about nothing in particular and about a campaign, sees their work, lets them go and hires them back", async ({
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
    await expect(room.getByRole("button")).toHaveText(["Strategist", "Copywriter", "Social manager", "Designer"]);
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

    // Letting someone go leaves their desk, with their name on it; they can be hired back.
    await room.getByRole("button", { name: "Open the Designer", exact: true }).click();
    const designer = page.getByRole("dialog", { name: "Designer", exact: true });
    await designer.getByRole("button", { name: "Let the Designer go" }).click();
    await expect(designer.getByRole("button", { name: "Hire the Designer back" })).toBeVisible();
    await expect(designer.getByRole("button", { name: "Talk to the Designer" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.reload();
    await page.screenshot({ path: testInfo.outputPath("room-one-gone.png") });
    await room.getByRole("button", { name: "Open the Designer, who was let go" }).click();
    await designer.getByRole("button", { name: "Hire the Designer back" }).click();
    await expect(designer.getByRole("button", { name: "Talk to the Designer" })).toBeVisible();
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
    await expect(room.getByRole("button")).toHaveText(["Strategist", "Copywriter", "Social manager", "Designer"]);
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
    await page.getByRole("button", { name: "إنهاء عمل المصمم" }).click();
    await expect(page.getByRole("button", { name: "إعادة توظيف المصمم" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: testInfo.outputPath("team-ar.png") });
  });
});
