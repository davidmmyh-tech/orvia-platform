import { expect, test } from "@playwright/test";
import { runSql } from "@orvistra/testing/e2e";
import { ADMIN_STATE_FILE, API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

const ACCOUNT = "00000000-0000-4000-8000-0000000000a1";
const WORKSPACE = "00000000-0000-4000-8000-0000000000a2";
const CONVERSATION = "00000000-0000-4000-8000-0000000000a3";
const ASKED = "00000000-0000-4000-8000-0000000000a4";
const REPLY = "00000000-0000-4000-8000-0000000000a5";
const FEEDBACK = "00000000-0000-4000-8000-0000000000a6";
/** A conversation belongs to a campaign (ai-and-chat.md). */
const CAMPAIGN = "00000000-0000-4000-8000-0000000000a7";

/** A reported chat reply, as the dashboard would leave it (its own e2e covers giving it). */
const SEED = `
INSERT INTO accounts (id, billing_country, currency, created_at) VALUES ('${ACCOUNT}', 'EG', 'EGP', now()) ON CONFLICT DO NOTHING;
INSERT INTO workspaces (id, account_id, name, created_at) VALUES ('${WORKSPACE}', '${ACCOUNT}', 'Test Business 60', now()) ON CONFLICT DO NOTHING;
INSERT INTO campaigns (id, workspace_id, goal, title, created_at, updated_at) VALUES ('${CAMPAIGN}', '${WORKSPACE}', 'A caption', 'A caption', now(), now()) ON CONFLICT DO NOTHING;
INSERT INTO chat_conversations (id, workspace_id, campaign_id, title, created_at, updated_at) VALUES ('${CONVERSATION}', '${WORKSPACE}', '${CAMPAIGN}', 'A caption', now(), now()) ON CONFLICT DO NOTHING;
INSERT INTO chat_messages (id, conversation_id, role, content, status, created_at) VALUES
  ('${ASKED}', '${CONVERSATION}', 'user', 'A caption with our spring price', 'complete', now() - interval '2 minutes'),
  ('${REPLY}', '${CONVERSATION}', 'assistant', 'Spring is here: everything at 5 dollars.', 'complete', now() - interval '1 minute') ON CONFLICT DO NOTHING;
INSERT INTO output_feedback (id, workspace_id, output_kind, output_id, action, model, provider, credits, rating, report_reason, notes, created_at, updated_at) VALUES
  ('${FEEDBACK}', '${WORKSPACE}', 'chat_reply', '${REPLY}', 'chat', 'simulated-chat', 'simulated', 3, 'not_good', 'wrong_facts', 'The price is invented.', now(), now()) ON CONFLICT DO NOTHING;
`;

test("an admin reads a reported reply, opens what was asked, marks it reviewed with a note, then deletes it", async ({ page }) => {
  runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, SEED);
  await page.goto("/");
  await page.getByRole("link", { name: "AI", exact: true }).click();
  // Workspace preparation (workspace-brief.md): no workspace here has a brief.
  await expect(page.getByRole("group", { name: "Workspaces prepared" })).toContainText("0");
  await expect(page.getByRole("group", { name: "Drafts used, 30 days" })).toContainText("0");
  await page.getByRole("link", { name: "Feedback on outputs" }).click();

  // The numbers, then the item with the first line of its notes.
  await expect(page.getByRole("row", { name: /simulated-chat.*Wrong or invented facts or prices: 1/ })).toBeVisible();
  const row = page.getByRole("row", { name: /Test Business 60/ });
  await expect(row).toContainText("The price is invented.");
  await expect(row).toContainText("New");
  await row.getByRole("button", { name: "Open" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Spring is here: everything at 5 dollars.")).toBeVisible();
  await expect(dialog.getByText("A caption with our spring price")).toBeHidden();
  await dialog.getByRole("button", { name: "Show request" }).click();
  await expect(dialog.getByText("A caption with our spring price")).toBeVisible();

  await dialog.getByLabel("Internal note").fill("Prices are not in the brief yet.");
  await dialog.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(dialog.getByRole("button", { name: "Save note" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("row", { name: /Test Business 60/ })).toContainText("Reviewed");

  // The filters live in the address: a reload keeps them.
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "New" }).click();
  await expect(page.getByText("No feedback matches.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No feedback matches.")).toBeVisible();
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "All statuses" }).click();

  await page.getByRole("row", { name: /Test Business 60/ }).getByRole("button", { name: "Open" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete item" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("No feedback matches.")).toBeVisible();
});
