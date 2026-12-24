import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, startCampaign, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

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

    // Everyone is on the team from the start, and each has a name tag that is a button.
    const room = page.getByRole("region", { name: "The team room" });
    await expect(room.getByRole("button")).toHaveText(["Web designer", "Social manager", "Designer", "Product designer", "Store manager", "Web designer"]);
    await page.screenshot({ path: testInfo.outputPath("room-still.png") });

    // Their work: nothing to review, and the whole history one step away.
    const person = page.getByRole("dialog", { name: "Web designer", exact: true });
    await room.getByRole("button", { name: "Open the Web designer", exact: true }).click();
    await person.getByRole("button", { name: "See the Web designer's work" }).click();
    await expect(page.getByRole("dialog", { name: "The Web designer's work" }).getByText("Nothing to review right now.")).toBeVisible();
    await page.getByRole("link", { name: "View work history" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Web designer's work history" })).toBeVisible();
    await expect(page.getByText(/When a campaign's plan gives the Web designer a task/)).toBeVisible();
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
    await expect(room.getByRole("button")).toHaveText(["Web designer", "Social manager", "Designer", "Product designer", "Store manager", "Web designer"]);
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
    await page.getByRole("link", { name: "Chat", exact: true }).click();
    // The simulated model repeats the message, so a message holding a block comes back with it.
    await page.getByRole("textbox", { name: "Message" }).fill('A 3D model of our jar ```proposal product_work {"make": "model3d", "note": "A round glass candle jar with a cork lid"} ```');
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    const card = page.getByRole("region", { name: "For your Product designer" });
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card.getByText("With your team")).toBeVisible();
    await card.getByRole("link", { name: "See it in Tasks" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
    await expect(page.getByText("A round glass candle jar with a cork lid")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("tasks.png"), fullPage: true });
  });
});
