import { randomUUID } from "node:crypto";
import { runSql } from "@orvistra/testing/e2e";
import type { Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { onAPlan, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };

/**
 * A week of numbers and one post for the workspace's Instagram account, straight into the
 * database, as the worker's reads leave them. The minute sweep that reads channels does not run
 * here (the setup empties Redis after the worker has registered its schedules; the sweep is
 * covered by the API's integration tests). Days are UTC, as the feature counts them.
 */
function readWeek(workspaceId: string, caption: string): void {
  runSql(
    stores,
    `BEGIN;
UPDATE social_accounts SET history_state = 'ready', numbers_read_at = timezone('utc', now()) WHERE workspace_id = '${workspaceId}' AND channel = 'instagram';
INSERT INTO channel_days (account_id, day, workspace_id, channel, followers, impressions, reach, views, likes, comments, shares, saves, clicks, posts)
  SELECT a.id, (timezone('utc', now()))::date - d, a.workspace_id, 'instagram', 4200 - d * 12, 900 + d * 40, 500 + d * 25, NULL, 40 + d, 6, 3, 2, 5, CASE WHEN d = 2 THEN 1 ELSE 0 END
  FROM social_accounts a, generate_series(0, 6) AS d WHERE a.workspace_id = '${workspaceId}' AND a.channel = 'instagram';
INSERT INTO channel_posts (id, workspace_id, account_id, channel, provider_ref, published_at, text, kind, impressions, reach, likes, comments, shares, saves, clicks, read_at, created_at, updated_at)
  SELECT '${randomUUID()}', a.workspace_id, a.id, 'instagram', 'e2e-post-1', timezone('utc', now()) - interval '2 days', '${caption}', 'picture', 1400, 800, 60, 9, 4, 3, 7, timezone('utc', now()), now(), now()
  FROM social_accounts a WHERE a.workspace_id = '${workspaceId}' AND a.channel = 'instagram';
COMMIT;`,
  );
}

async function connectInstagram(page: Page, labels: { channels: string; connect: string; done: string }): Promise<string> {
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  // Connecting a channel needs a plan (free-account.md).
  await onAPlan(page);
  await page.getByRole("link", { name: labels.channels, exact: true }).click();
  await page.getByRole("button", { name: labels.connect }).click();
  await page.getByRole("button", { name: labels.done }).click();
  return workspaceId;
}

test.describe("social analytics (docs/features/social-analytics.md)", () => {
  test("an owner with no channel is led to connect one; with a week read, sees the numbers, the posts and one post's page", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 80");
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "No channel is connected yet" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("analytics-none.png"), fullPage: true });

    const workspaceId = await connectInstagram(page, { channels: "Channels", connect: "Connect Instagram", done: "Done" });
    readWeek(workspaceId, "Canvas totes are back");
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    // Seven days of 500 + 25d reach: 4,025 in the last 30 days.
    await expect(page.getByRole("group", { name: "Reach" }).getByText("4K")).toBeVisible();
    await expect(page.getByRole("group", { name: "Followers" }).getByText("4.2K")).toBeVisible();
    // Not given is a dash, never a 0.
    await expect(page.getByRole("group", { name: "Views" }).getByText("Not given by this channel")).toBeVisible();
    await expect(page.getByRole("region", { name: "Followers" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Best posts" }).getByRole("link", { name: /Canvas totes are back/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("analytics-overview.png"), fullPage: true });

    // The period goes to the address and survives a reload.
    await page.getByRole("combobox", { name: "Period" }).click();
    await page.getByRole("option", { name: "Last 7 days" }).click();
    await expect(page).toHaveURL(/period=7d/);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Period" })).toHaveText("Last 7 days");

    await page.getByRole("tab", { name: "Posts" }).click();
    const posts = page.getByRole("table", { name: "Posts" });
    await expect(posts.getByRole("link", { name: /Canvas totes are back/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("analytics-posts.png"), fullPage: true });

    await page.getByRole("tab", { name: "Audience" }).click();
    await expect(page.getByText(/The audience of Instagram has not been read yet/)).toBeVisible();
    await page.getByRole("tab", { name: "Campaigns" }).click();
    await expect(page.getByText("No campaign has posts yet")).toBeVisible();

    await page.getByRole("tab", { name: "Posts" }).click();
    await posts.getByRole("link", { name: /Canvas totes are back/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Post on Instagram" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Reach" }).getByText("800")).toBeVisible();
    await expect(page.getByRole("region", { name: "Comments" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("analytics-post.png"), fullPage: true });
    await page.getByRole("link", { name: "All posts" }).click();
    await expect(page.getByRole("tab", { name: "Posts" })).toHaveAttribute("aria-selected", "true");
  });

  test("in Arabic: the analytics page reads right to left, in light and dark", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner-ar"), "Test Business 81", "ar");
    const workspaceId = await connectInstagram(page, { channels: "القنوات", connect: "اربط إنستجرام", done: "تم" });
    readWeek(workspaceId, "حقائب القماش عادت");
    await page.getByRole("link", { name: "التحليلات", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "التحليلات" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("group", { name: "الوصول" })).toBeVisible();
    await expect(page.getByRole("region", { name: "أحسن المنشورات" }).getByRole("link", { name: /حقائب القماش عادت/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("analytics-ar.png"), fullPage: true });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.screenshot({ path: testInfo.outputPath("analytics-ar-dark.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath("analytics-ar-dark-390.png"), fullPage: true });
  });
});
