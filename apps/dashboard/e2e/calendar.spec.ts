import { randomUUID } from "node:crypto";
import { runSql } from "@orvistra/testing/e2e";
import type { Locator, Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
const DAY_MS = 86_400_000;

/** A campaign with two posts three days from now, straight into the database: one waiting for its time, one that already went out. Instants are kept in UTC. */
function posts(workspaceId: string): void {
  const campaignId = randomUUID();
  const at = `date_trunc('day', timezone('utc', now())) + interval '3 days 12 hours'`;
  runSql(
    stores,
    `BEGIN;
INSERT INTO campaigns (id, workspace_id, goal, title, created_at, updated_at) VALUES ('${campaignId}', '${workspaceId}', 'Sell the gift sets', 'Sell the gift sets', now(), now());
INSERT INTO chat_conversations (id, workspace_id, campaign_id, title, created_at, updated_at) VALUES ('${randomUUID()}', '${workspaceId}', '${campaignId}', 'Sell the gift sets', now(), now());
INSERT INTO posts (id, workspace_id, campaign_id, position, channel, caption, hashtags, scheduled_at, publish_state, published_at, created_at, updated_at) VALUES
  ('${randomUUID()}', '${workspaceId}', '${campaignId}', 0, 'facebook', 'Waiting post', '{}', ${at}, 'scheduled', NULL, now(), now()),
  ('${randomUUID()}', '${workspaceId}', '${campaignId}', 1, 'instagram', 'Sent post', '{}', ${at}, 'published', timezone('utc', now()), now(), now());
COMMIT;`,
  );
}

/**
 * Drags with the mouse, in steps: a drag starts only after the pointer has moved a little. The day
 * is put in the middle of the window first: late in a month its row is near the bottom edge, where
 * a drag scrolls the page by itself and the day slides from under the pointer. `taken`: the day
 * can take the post, so the drop waits until the page marks it as the day under the pointer.
 */
async function drag(page: Page, from: Locator, to: Locator, taken = false): Promise<void> {
  await to.evaluate((cell) => cell.scrollIntoView({ block: "center" }));
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 12, { steps: 12 });
  if (taken) await expect(to).toHaveClass(/bg-nav-active/);
  await page.mouse.up();
  // For 50 ms after a drop the drag library ignores clicks, so the drop is not read as one: no person clicks that soon, a test does.
  await page.waitForTimeout(100);
}

test.describe("the calendar (docs/features/posts-and-calendar.md)", () => {
  test("a post is dragged to another day and keeps its time; never to a day that has passed; a post that went out stays", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 72");
    const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    posts(workspaceId);
    await page.getByRole("link", { name: "Calendar", exact: true }).click();

    const day = (date: Date) => page.getByRole("gridcell", { name: new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(date), exact: true });
    const month = (date: Date) => `${String(date.getFullYear())}-${String(date.getMonth())}`;
    // Noon UTC three days from now, on this machine's own clock.
    const now = new Date();
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 3, 12));
    const next = new Date(from.getTime() + DAY_MS);
    if (month(next) !== month(now)) await page.getByRole("button", { name: "Next month" }).click();
    const waiting = page.getByRole("grid").getByRole("button", { name: "Open the post: Waiting post" });
    const sent = page.getByRole("grid").getByRole("button", { name: "Open the post: Sent post" });
    await expect(day(from).getByRole("button")).toHaveCount(2);
    const time = (await waiting.textContent())!.replace("Facebook", "");

    // To the next day: it stands there at once, at the same time, and stays after a reload.
    await drag(page, waiting, day(next), true);
    await expect(day(next).getByRole("button", { name: "Open the post: Waiting post" })).toContainText(time);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("calendar-moved.png"), fullPage: true });
    await page.reload();
    if (month(next) !== month(now)) await page.getByRole("button", { name: "Next month" }).click();
    await expect(day(next).getByRole("button", { name: "Open the post: Waiting post" })).toContainText(time);

    // A post that went out stays on its day.
    await drag(page, sent, day(next));
    await expect(day(from).getByRole("button", { name: "Open the post: Sent post" })).toBeVisible();

    // Never to a day that has passed, when one is on the page.
    const yesterday = day(new Date(now.getTime() - DAY_MS));
    if ((await yesterday.count()) > 0) {
      await drag(page, waiting, yesterday);
      await expect(day(next).getByRole("button", { name: "Open the post: Waiting post" })).toBeVisible();
    }

    // A short press still opens the post.
    await waiting.click();
    await expect(page.getByRole("dialog", { name: "Post" })).toBeVisible();
  });
});
