import { expect, test } from "@playwright/test";
import { runSql } from "@orvistra/testing/e2e";
import { ADMIN_STATE_FILE, API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

const ACCOUNT = "00000000-0000-4000-8000-0000000000e5";
const WORKSPACE = "00000000-0000-4000-8000-0000000000e6";
const USER = "00000000-0000-4000-8000-0000000000e7";
const CONVERSATION = "00000000-0000-4000-8000-0000000000e8";

/**
 * A merchant who wrote to support from their website's page and waits (the dashboard's e2e covers
 * writing it). Put back as it was on a second run: open, taken by nobody, with only their line.
 */
const SEED = `
BEGIN;
INSERT INTO accounts (id, created_at) VALUES ('${ACCOUNT}', now()) ON CONFLICT DO NOTHING;
INSERT INTO workspaces (id, account_id, name, created_at) VALUES ('${WORKSPACE}', '${ACCOUNT}', 'Test Business 95', now()) ON CONFLICT DO NOTHING;
INSERT INTO users (id, email, name, password_hash, locale, created_at, updated_at) VALUES ('${USER}', 'owner-95@example.test', 'Test Owner 95', 'not-a-hash', 'ar', now(), now()) ON CONFLICT DO NOTHING;
INSERT INTO account_members (id, account_id, user_id, role, created_at) VALUES (gen_random_uuid(), '${ACCOUNT}', '${USER}', 'owner', now()) ON CONFLICT DO NOTHING;
DELETE FROM support_conversations WHERE id = '${CONVERSATION}';
INSERT INTO support_conversations (id, user_id, account_id, workspace_id, page, status, status_since, created_at, last_line_at)
  VALUES ('${CONVERSATION}', '${USER}', '${ACCOUNT}', '${WORKSPACE}', '/w/${WORKSPACE}/website', 'waiting_on_staff', now() - interval '20 minutes', now() - interval '20 minutes', now() - interval '20 minutes');
INSERT INTO support_lines (id, conversation_id, user_id, body, created_at) VALUES (gen_random_uuid(), '${CONVERSATION}', '${USER}', 'e2e: متجري مش بيتنشر', now() - interval '20 minutes');
COMMIT;
`;

/** docs/features/support-chat.md: staff find a waiting merchant, take the conversation, answer, leave a note, and close it. */
test("an admin takes a merchant's conversation, answers, adds a note for staff and closes it", async ({ page }) => {
  runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, SEED);
  // The feature is on (feature-flags-and-audit.md): turned on as staff do, which the API reads at once.
  await page.goto("/flags");
  const toggle = page.getByRole("row", { name: /Support chat/ }).getByRole("switch");
  if ((await toggle.getAttribute("aria-checked")) !== "true") {
    const saved = page.waitForResponse((response) => response.url().endsWith("/v1/admin/flags/support_chat") && response.request().method() === "PUT");
    await toggle.click();
    expect((await saved).status()).toBe(200);
  }
  await page.getByRole("link", { name: "Support", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();

  // Waiting, taken by nobody.
  const row = page.getByRole("row", { name: /Test Owner 95/ });
  await expect(row).toContainText("Test Business 95");
  await expect(row).toContainText("Not taken");
  await row.getByRole("link", { name: "Test Owner 95" }).click();
  await expect(page).toHaveURL(new RegExp(`/support/${CONVERSATION}$`));

  // The merchant's words as written, and who wrote, from where.
  await expect(page.getByText("e2e: متجري مش بيتنشر")).toBeVisible();
  const who = page.getByRole("complementary", { name: "Who wrote" });
  await expect(who).toContainText("owner-95@example.test");
  await expect(who).toContainText("Arabic");
  await expect(who).toContainText(`/w/${WORKSPACE}/website`);
  await expect(who.getByRole("link", { name: "Open the account" })).toHaveAttribute("href", `/accounts/${ACCOUNT}`);

  await page.getByRole("button", { name: "Take it" }).click();
  await expect(page.getByText("With you")).toBeVisible();

  await page.getByRole("textbox", { name: "Answer the merchant" }).fill("e2e: fill in your four policies, then publish.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("e2e: fill in your four policies, then publish.")).toBeVisible();
  await expect(page.getByText("Waiting on the merchant")).toBeVisible();

  await page.getByRole("switch", { name: "Note for staff" }).click();
  await page.getByRole("textbox", { name: "Write a note for staff" }).fill("e2e: their refund policy is empty.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("e2e: their refund policy is empty.")).toBeVisible();
  await expect(page.getByText(/^Note by /)).toBeVisible();

  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  await expect(page.getByText(/This conversation is closed\./)).toBeVisible();

  // It is among the closed.
  await page.getByRole("link", { name: "Support" }).first().click();
  await page.getByRole("tab", { name: "Closed" }).click();
  await expect(page.getByRole("row", { name: /Test Owner 95/ })).toBeVisible();
});

/** The hours: an admin gives a day hours and saves them (the defaults first: Friday has none). */
test("an admin sets support's hours", async ({ page }) => {
  runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, "DELETE FROM support_hours;");
  await page.goto("/support/hours");
  await expect(page.getByRole("heading", { level: 1, name: "Support hours" })).toBeVisible();
  const friday = page.getByRole("listitem").filter({ hasText: "Friday" });
  await expect(friday).not.toContainText("–");

  await page.getByRole("button", { name: "Edit Friday" }).click();
  await page.getByRole("button", { name: "Add hours" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save hours" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(friday).toContainText("10:00 – 18:00");
});
