import { randomUUID } from "node:crypto";
import { runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { onAPlan, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };

/**
 * A campaign with one Facebook post that missed its time, straight into the database. The minute
 * sweep that sends due posts does not run here (the setup empties Redis after the worker has
 * registered its schedules; the sweep is covered by the API's integration tests), so the journey
 * sends the post the way a person does. Instants are kept in UTC, whatever the database's own clock.
 */
function missedPost(workspaceId: string, caption: string): void {
  const campaignId = randomUUID();
  runSql(
    stores,
    `BEGIN;
INSERT INTO campaigns (id, workspace_id, goal, title, created_at, updated_at) VALUES ('${campaignId}', '${workspaceId}', 'Sell the gift sets', 'Sell the gift sets', now(), now());
INSERT INTO chat_conversations (id, workspace_id, campaign_id, title, created_at, updated_at) VALUES ('${randomUUID()}', '${workspaceId}', '${campaignId}', 'Sell the gift sets', now(), now());
INSERT INTO posts (id, workspace_id, campaign_id, position, channel, caption, hashtags, scheduled_at, publish_state, publish_reason, created_at, updated_at)
  VALUES ('${randomUUID()}', '${workspaceId}', '${campaignId}', 0, 'facebook', '${caption}', '{gifts}', timezone('utc', now()) - interval '2 hours', 'missed', 'missed', now(), now());
COMMIT;`,
  );
}

test.describe("social publishing (docs/features/social-publishing.md)", () => {
  test("an owner connects channels through their sign-in, picks a Page, makes TikTok's choices; a post that missed its time is sent and shows as published; a channel is disconnected", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 70");
    // Going live on social needs a plan (free-account.md).
    await onAPlan(page);
    const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    await page.getByRole("link", { name: "Channels", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Channels" })).toBeVisible();
    const row = (channel: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name: channel, exact: true }) });
    await expect(row("Instagram").getByText("Not connected")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("channels-empty.png"), fullPage: true });

    // The simulated sign-in comes straight back: Instagram has one place to post to.
    await page.getByRole("button", { name: "Connect Instagram" }).click();
    await expect(page.getByText("Instagram is connected.")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(row("Instagram").getByText("Connected", { exact: true })).toBeVisible();

    // Facebook reaches two Pages: one is picked.
    await page.getByRole("button", { name: "Connect Facebook" }).click();
    const choose = page.getByRole("dialog", { name: "Where do your Facebook posts go?" });
    await expect(choose.getByRole("listitem")).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath("channels-choose.png") });
    await choose.getByRole("button", { name: "Use Simulated Page Two" }).click();
    await expect(page.getByText("Facebook is connected.")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(row("Facebook").getByText("Simulated Page Two")).toBeVisible();

    // TikTok: connected, and nothing goes out before the person's own choices.
    await page.getByRole("button", { name: "Connect TikTok" }).click();
    await expect(page.getByText("TikTok is connected.")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(row("TikTok").getByText("One more step")).toBeVisible();
    await row("TikTok").getByRole("button", { name: "Choose" }).click();
    const choices = page.getByRole("dialog", { name: "Your TikTok posts" });
    await choices.getByRole("button", { name: "Save" }).click();
    await expect(choices.getByRole("combobox", { name: "Who can see your posts" })).toHaveAttribute("aria-invalid", "true");
    await choices.getByRole("combobox", { name: "Who can see your posts" }).click();
    await page.getByRole("option", { name: "Only you" }).click();
    await choices.getByRole("checkbox").click();
    await choices.getByRole("button", { name: "Save" }).click();
    await expect(row("TikTok").getByText("Seen by: Only you, comments off.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("channels-connected.png"), fullPage: true });

    // A post that missed its time says so on the calendar; the person sends it, and it goes out to the connected Page.
    missedPost(workspaceId, "Gift sets are back");
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    const chip = page.getByRole("grid").getByRole("button", { name: "Open the post: Gift sets are back" });
    await expect(chip).toContainText("Missed");
    await chip.click();
    const post = page.getByRole("dialog", { name: "Post" });
    await expect(post.getByText(/time passed before it could go out/)).toBeVisible();
    await post.getByRole("button", { name: "Send it now" }).click();
    await expect(post.getByText(/^Published on /)).toBeVisible();
    await expect(post.getByRole("link", { name: "View the post" })).toHaveAttribute("href", /social\.example\.test\/facebook\//);
    await expect(post.getByRole("button", { name: "Save" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("post-published.png") });
    await post.getByRole("button", { name: "Cancel" }).click();
    await expect(chip).toContainText("Published");

    // Disconnecting asks once more.
    await page.getByRole("link", { name: "Channels", exact: true }).click();
    await page.getByRole("button", { name: "Disconnect Instagram" }).click();
    await page.getByRole("dialog", { name: "Disconnect Instagram?" }).getByRole("button", { name: "Disconnect" }).click();
    await expect(row("Instagram").getByText("Not connected")).toBeVisible();
  });

  test("in Arabic: the channels page reads right to left, and a channel is connected", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner-ar"), "Test Business 71", "ar");
    await onAPlan(page);
    await page.getByRole("link", { name: "القنوات", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "القنوات" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByRole("button", { name: "اربط لينكد إن" }).click();
    const choose = page.getByRole("dialog", { name: "منشورات لينكد إن بتاعتك تنزل فين؟" });
    await choose.getByRole("button", { name: "استخدم Simulated Company" }).click();
    await expect(page.getByText("لينكد إن اتربطت.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("channels-ar.png"), fullPage: true });
  });
});
