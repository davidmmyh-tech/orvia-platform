import { runSql } from "@orvistra/testing/e2e";
import { expect, type Page, test } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL, MESSAGES_STORE, storeUrl } from "./env";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
/** A real 1×1 PNG: the API reads and resizes what it is sent. */
const PICTURE = { name: "damaged-box.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") };

/** Each test's own words, so a retry or a second run never meets what an earlier one left. */
const mark = () => Math.random().toString(36).slice(2, 8);

/** Fails the test unless exactly one row of `table` matches `where`. */
const expectOne = (table: string, where: string) => runSql(stores, `DO $$ BEGIN IF (SELECT count(*) FROM ${table} WHERE ${where}) <> 1 THEN RAISE EXCEPTION 'expected one row in ${table}'; END IF; END $$;`);

/** What answering in the dashboard leaves behind: the store's line, and the chat no longer waiting. The bubble asks for new lines every few seconds when no live connection is set up, as in this run. */
const answer = (shopperLine: string, body: string) =>
  runSql(
    stores,
    `WITH chat AS (SELECT c.id FROM store_chats c JOIN store_chat_lines l ON l.chat_id = c.id WHERE c.store_id = '${MESSAGES_STORE.id}' AND l.body = '${shopperLine}')
     INSERT INTO store_chat_lines (id, chat_id, author, body, created_at) SELECT gen_random_uuid(), chat.id, 'merchant', '${body}', now() FROM chat;
     UPDATE store_chats SET waiting_since = NULL, last_line_at = now(), changed_at = now() WHERE id IN (SELECT chat_id FROM store_chat_lines WHERE body = '${shopperLine}');`,
  );

const openBubble = async (page: Page, name: string) => {
  await page.getByRole("button", { name }).click();
  return page.getByRole("dialog", { name });
};

/** A store's messages and live chat on its pages (docs/features/sites/messages.md), in English and Arabic. */
test.describe("a store's messages and chat", () => {
  // Each test is a shopper of its own address: the store's limits count per address, and a run may repeat.
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${String(Math.floor(Math.random() * 250) + 1)}` });
  });

  test("a shopper sends a question from the contact page, and the store keeps it with how to answer", async ({ page }) => {
    const question = `e2e question ${mark()}: do you deliver to Aswan?`;
    await page.goto(storeUrl(MESSAGES_STORE.slug, "/contact"));
    await expect(page.getByRole("heading", { name: "Send us a message" })).toBeVisible();
    // Nothing to answer them on: the form says so, and sends nothing.
    await page.getByLabel("A question").check();
    await page.getByLabel("Your message").fill(question);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Add an email or a phone number so we can answer you.")).toBeVisible();

    await page.getByLabel("Email").fill("shopper-e2e-9@example.test");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("status").getByText("Thank you. We have your message.")).toBeVisible();
    expectOne("store_messages", `store_id = '${MESSAGES_STORE.id}' AND kind = 'question' AND status = 'new' AND body = '${question}' AND email = 'shopper-e2e-9@example.test' AND language = 'en' AND source = 'contact'`);
  });

  test("a shopper chats with words and a picture, the store answers, and the chat is there again after a reload", async ({ page }) => {
    const said = `e2e chat ${mark()}: the box came damaged`;
    const answered = `e2e answer ${mark()}: we will send another today`;
    await page.goto(storeUrl(MESSAGES_STORE.slug, "/"));
    const chat = await openBubble(page, "Chat with us");
    await expect(chat.getByText("We're here now.", { exact: false })).toBeVisible();

    await chat.getByLabel("Your message").fill(said);
    const chooser = page.waitForEvent("filechooser");
    await chat.getByRole("button", { name: "Add a picture" }).click();
    await (await chooser).setFiles(PICTURE);
    await expect(chat.getByText("Picture to send: damaged-box.png")).toBeVisible();
    await chat.getByRole("button", { name: "Send" }).click();

    await expect(chat.getByText(said)).toBeVisible();
    await expect(chat.getByRole("img", { name: "A picture sent in the chat" })).toBeVisible();
    // The picture is served through the store's own host, from this chat only.
    await expect.poll(() => chat.getByRole("img", { name: "A picture sent in the chat" }).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expectOne("store_chats", `store_id = '${MESSAGES_STORE.id}' AND status = 'open' AND waiting_since IS NOT NULL AND language = 'en' AND id IN (SELECT chat_id FROM store_chat_lines WHERE body = '${said}')`);

    answer(said, answered);
    await expect(chat.getByText(answered)).toBeVisible({ timeout: 10_000 });

    // The same browser finds its chat again.
    await page.reload();
    const again = await openBubble(page, "Chat with us");
    await expect(again.getByText(said)).toBeVisible();
    await expect(again.getByText(answered)).toBeVisible();
    // Its token stays in a cookie the page cannot read.
    expect(await page.evaluate(() => document.cookie)).not.toContain("orvistra_chat");
  });

  test("in Arabic, the bubble and the contact form speak Egyptian Arabic, and a line reaches the store", async ({ page }) => {
    const said = `e2e شات ${mark()}: عندكم مقاس أكبر؟`;
    const answered = `e2e رد ${mark()}: أيوه، عندنا`;
    const complaint = `e2e شكوى ${mark()}: الطلب اتأخر`;
    await page.goto(storeUrl(MESSAGES_STORE.slug, "/ar"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const chat = await openBubble(page, "كلّمنا");
    await expect(chat.getByText("إحنا موجودين دلوقتي.", { exact: false })).toBeVisible();
    await chat.getByLabel("رسالتك").fill(said);
    await chat.getByRole("button", { name: "ابعت" }).click();
    await expect(chat.getByText(said)).toBeVisible();
    expectOne("store_chats", `store_id = '${MESSAGES_STORE.id}' AND language = 'ar' AND id IN (SELECT chat_id FROM store_chat_lines WHERE body = '${said}')`);

    answer(said, answered);
    await expect(chat.getByText(answered)).toBeVisible({ timeout: 10_000 });
    await chat.getByRole("button", { name: "اقفل الشات" }).click();

    await page.goto(storeUrl(MESSAGES_STORE.slug, "/ar/contact"));
    await expect(page.getByRole("heading", { name: "ابعت لنا رسالة" })).toBeVisible();
    await page.getByLabel("شكوى").check();
    await page.getByLabel("رسالتك").first().fill(complaint);
    await page.getByLabel("رقم الموبايل").first().fill("01012345678");
    await page.getByRole("button", { name: "ابعت الرسالة" }).click();
    await expect(page.getByRole("status").getByText("شكرًا ليك. رسالتك وصلت.")).toBeVisible();
    expectOne("store_messages", `store_id = '${MESSAGES_STORE.id}' AND kind = 'complaint' AND language = 'ar' AND body = '${complaint}' AND phone IS NOT NULL AND email IS NULL`);
  });
});
