import { runSql } from "@orvistra/testing/e2e";
import type { Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
const workspaceOf = (page: Page) => /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;

/**
 * Support answers, as staff would from the admin (the admin's own e2e covers that side,
 * apps/admin/e2e/support.spec.ts): a staff member writes in the user's open conversation, which
 * then waits on the user, unread.
 */
function supportAnswers(workspaceId: string, words: string): void {
  runSql(
    stores,
    `BEGIN;
INSERT INTO staff_users (id, username, display_name, password_hash, role, created_at, updated_at)
  VALUES ('00000000-0000-4000-8000-0000000000f5', 'test-support-e2e', 'Test Support', 'not-a-hash', 'support', now(), now()) ON CONFLICT DO NOTHING;
INSERT INTO support_lines (id, conversation_id, staff_id, body, created_at)
  SELECT gen_random_uuid(), id, '00000000-0000-4000-8000-0000000000f5', '${words}', now() FROM support_conversations WHERE workspace_id = '${workspaceId}' AND status <> 'closed';
UPDATE support_conversations SET status = 'waiting_on_merchant', status_since = now(), staff_id = '00000000-0000-4000-8000-0000000000f5', unread_by_user = true, last_line_at = now()
  WHERE workspace_id = '${workspaceId}' AND status <> 'closed';
COMMIT;`,
  );
}

/** Help from Orvistra's support in the dashboard (docs/features/support-chat.md). */
test.describe("help from support", () => {
  test("a user writes to support from a page and reads the answer", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 96");
    const workspaceId = workspaceOf(page);

    await page.getByRole("button", { name: "Help", exact: true }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("heading", { name: "Help from Orvistra" })).toBeVisible();
    await panel.getByRole("textbox", { name: "Write to support" }).fill("e2e: how do I publish my store?");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByText("e2e: how do I publish my store?")).toBeVisible();
    await expect(panel.getByRole("textbox", { name: "Write to support" })).toHaveValue("");
    // It keeps where the user was: the workspace and the page, never a query.
    runSql(stores, `DO $$ BEGIN IF (SELECT count(*) FROM support_conversations WHERE workspace_id = '${workspaceId}' AND page = '/w/${workspaceId}' AND status = 'waiting_on_staff') <> 1 THEN RAISE EXCEPTION 'expected the conversation'; END IF; END $$;`);

    supportAnswers(workspaceId, "e2e: open Website, then Publish.");
    await page.reload();
    // The dot says support answered; opening the panel reads it.
    await page.getByRole("button", { name: "Help: support answered you" }).click();
    await expect(page.getByRole("dialog").getByText("e2e: open Website, then Publish.")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Test Support, Orvistra support")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Help", exact: true })).toBeVisible();
  });

  test("in Arabic, the same", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner-ar"), "Test Business 97", "ar");
    const workspaceId = workspaceOf(page);

    await page.getByRole("button", { name: "المساعدة", exact: true }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("heading", { name: "مساعدة من أورفيسترا" })).toBeVisible();
    await panel.getByRole("textbox", { name: "اكتب للدعم" }).fill("e2e: أنشر متجري إزاي؟");
    await panel.getByRole("button", { name: "ابعت" }).click();
    await expect(panel.getByText("e2e: أنشر متجري إزاي؟")).toBeVisible();

    supportAnswers(workspaceId, "e2e: افتح الموقع ودوس نشر.");
    await page.reload();
    await page.getByRole("button", { name: "المساعدة: الدعم رد عليك" }).click();
    await expect(page.getByRole("dialog").getByText("e2e: افتح الموقع ودوس نشر.")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Test Support، دعم أورفيسترا")).toBeVisible();
  });
});
