import { runSql } from "@orvistra/testing/e2e";
import type { Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
const workspaceOf = (page: Page) => /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;

/**
 * What shoppers leave a public store, without the stores app (sites e2e covers the shopper's side,
 * apps/sites/e2e/messages.spec.ts): the workspace's account pays, staff gave it its website, its
 * store (every workspace has one) is published at `slug`, and a shopper left a question and started a chat that has waited
 * ten minutes for an answer.
 */
function storeWithAShopper(workspaceId: string, slug: string, words: { question: string; chat: string; language: "en" | "ar" }): void {
  runSql(
    stores,
    `BEGIN;
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at)
  SELECT gen_random_uuid(), account_id, 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', gen_random_uuid(), now(), now() FROM workspaces WHERE id = '${workspaceId}';
UPDATE workspaces SET website_given_at = now() WHERE id = '${workspaceId}';
-- The store's row is made on its first read, and nothing has read it yet when the workspace opens on its chat.
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, published_at, created_at, updated_at)
  VALUES (gen_random_uuid(), '${workspaceId}', '${slug}', ARRAY['en','ar'], 'en', now(), now(), now(), now())
  ON CONFLICT (workspace_id) DO UPDATE SET slug = EXCLUDED.slug, languages = EXCLUDED.languages, default_language = 'en', set_up_at = now(), published_at = now(), updated_at = now();
INSERT INTO store_messages (id, store_id, kind, body, email, language, source, status, created_at, changed_at)
  SELECT gen_random_uuid(), id, 'question', '${words.question}', 'shopper-e2e@example.test', '${words.language}', 'contact', 'new', now(), now() FROM stores WHERE slug = '${slug}';
WITH chat AS (
  INSERT INTO store_chats (id, store_id, token_hash, status, name, phone, language, created_at, last_line_at, waiting_since, unread_by_merchant, changed_at)
  SELECT gen_random_uuid(), id, md5(random()::text), 'open', 'Test Shopper', '+201000000009', '${words.language}', now() - interval '10 minutes', now() - interval '10 minutes', now() - interval '10 minutes', true, now() FROM stores WHERE slug = '${slug}'
  RETURNING id)
INSERT INTO store_chat_lines (id, chat_id, author, body, created_at) SELECT gen_random_uuid(), id, 'shopper', '${words.chat}', now() - interval '10 minutes' FROM chat;
COMMIT;`,
  );
}

/** Fails the test unless exactly one row of `table` matches `where`. */
const expectOne = (table: string, where: string) => runSql(stores, `DO $$ BEGIN IF (SELECT count(*) FROM ${table} WHERE ${where}) <> 1 THEN RAISE EXCEPTION 'expected one row in ${table}'; END IF; END $$;`);

/** A store's messages and live chat in the dashboard (docs/features/sites/messages.md). */
test.describe("a store's messages and chats", () => {
  test("an owner reads a message, answers and closes a chat, and sets the chat's hours", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 85");
    const workspaceId = workspaceOf(page);
    storeWithAShopper(workspaceId, "test-store-85", { question: "e2e: do you ship to Aswan?", chat: "e2e: is the blue one in stock?", language: "en" });

    // The top bar counts both, and leads to the store's messages.
    await page.reload();
    await page.getByRole("button", { name: "Messages: 2 new" }).click();
    await page.getByRole("menuitem", { name: /Test Business 85/ }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/messages$`));
    await expect(page.getByText("In Test Business 85")).toBeVisible();

    const question = page.getByRole("listitem").filter({ hasText: "e2e: do you ship to Aswan?" });
    await expect(question.getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:shopper-e2e@example.test");
    await question.getByRole("button", { name: "Mark done" }).click();
    await expect(page.getByText("e2e: do you ship to Aswan?")).toHaveCount(0);

    // The chat waits for an answer.
    await page.getByRole("navigation", { name: "Messages and chats" }).getByRole("link", { name: /^Chats/ }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/messages/chats$`));
    const waiting = page.getByRole("link", { name: /Test Shopper/ });
    await expect(waiting.getByText("Waiting for an answer")).toBeVisible();
    await waiting.click();
    await expect(page.getByText("e2e: is the blue one in stock?")).toBeVisible();
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/201000000009");

    await page.getByLabel("Your answer").fill("e2e: yes, two are left");
    await page.getByLabel("Your answer").press("Enter");
    await expect(page.getByText("e2e: yes, two are left")).toBeVisible();
    await expect(page.getByLabel("Your answer")).toHaveValue("");
    await expect(page.getByRole("link", { name: /Test Shopper/ }).getByText("Waiting for an answer")).toHaveCount(0);
    expectOne("store_chat_lines", `author = 'merchant' AND body = 'e2e: yes, two are left' AND user_id IS NOT NULL`);

    await page.getByRole("button", { name: "Close the chat" }).click();
    await expect(page.getByText(/This chat is closed\./)).toBeVisible();
    await expect(page.getByLabel("Your answer")).toHaveCount(0);

    // The chat's switch and hours: Saturday gets hours, one day open at a time.
    await page.getByRole("button", { name: "Chat settings" }).click();
    const settings = page.getByRole("dialog", { name: "Your store's chat" });
    await settings.getByRole("switch", { name: "Chat is on" }).click();
    await settings.getByRole("button", { name: "Edit Saturday" }).click();
    await settings.getByRole("button", { name: "Add hours" }).click();
    await settings.getByRole("button", { name: "Done" }).click();
    await expect(settings.getByRole("listitem").filter({ hasText: "Saturday" })).toContainText("10:00 – 18:00");
    await settings.getByRole("button", { name: "Save" }).click();
    await expect(settings.getByText("Your chat settings are saved.")).toBeVisible();
    expectOne("store_chat_settings s JOIN stores ON stores.id = s.store_id", `stores.slug = 'test-store-85' AND s.enabled AND s.hours -> 'days' -> '6' = '[{"from":"10:00","to":"18:00"}]'::jsonb`);
  });

  test("in Arabic, the chats speak Egyptian Arabic and an answer reaches the chat", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 86", "ar");
    const workspaceId = workspaceOf(page);
    storeWithAShopper(workspaceId, "test-store-86", { question: "e2e: بتشحنوا أسوان؟", chat: "e2e: عندكم مقاس أكبر؟", language: "ar" });

    await page.goto(`/w/${workspaceId}/messages/chats`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("navigation", { name: "الرسايل والمحادثات" })).toBeVisible();
    const waiting = page.getByRole("link", { name: /Test Shopper/ });
    await expect(waiting.getByText("مستني رد")).toBeVisible();
    await waiting.click();
    await expect(page.getByText("e2e: عندكم مقاس أكبر؟")).toBeVisible();

    await page.getByLabel("ردّك").fill("e2e: أيوه، عندنا");
    await page.getByRole("button", { name: "ابعت" }).click();
    await expect(page.getByText("e2e: أيوه، عندنا")).toBeVisible();
    expectOne("store_chat_lines", `author = 'merchant' AND body = 'e2e: أيوه، عندنا'`);

    await page.getByRole("button", { name: "إعدادات الشات" }).click();
    const settings = page.getByRole("dialog", { name: "الشات في متجرك" });
    await expect(settings.getByRole("listitem").first()).toContainText("السبت");
    await page.keyboard.press("Escape");
    await expect(settings).toHaveCount(0);

    await page.getByRole("navigation", { name: "الرسايل والمحادثات" }).getByRole("link", { name: /^الرسايل/ }).click();
    await expect(page.getByText("e2e: بتشحنوا أسوان؟")).toBeVisible();
  });
});
