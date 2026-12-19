import { expect, test } from "@playwright/test";
import { runSql } from "@orvistra/testing/e2e";
import { ADMIN_STATE_FILE, API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

const ACCOUNT = "00000000-0000-4000-8000-0000000000d1";
const WORKSPACE = "00000000-0000-4000-8000-0000000000d2";
const STORE = "00000000-0000-4000-8000-0000000000d3";
const REPORT = "00000000-0000-4000-8000-0000000000d4";
const SLUG = "test-store-90";

/** A store with one open report, as a visitor would leave it (the sites app's own e2e covers sending it). Put back as it was on a second run. */
const SEED = `
INSERT INTO accounts (id, billing_country, currency, created_at) VALUES ('${ACCOUNT}', 'EG', 'EGP', now()) ON CONFLICT DO NOTHING;
INSERT INTO workspaces (id, account_id, name, created_at) VALUES ('${WORKSPACE}', '${ACCOUNT}', 'Test Business 90', now()) ON CONFLICT DO NOTHING;
INSERT INTO stores (id, workspace_id, slug, country, languages, default_language, set_up_at, created_at, updated_at) VALUES
  ('${STORE}', '${WORKSPACE}', '${SLUG}', 'EG', ARRAY['en'], 'en', now(), now(), now())
  ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, suspended_at = NULL, updated_at = now();
INSERT INTO store_reports (id, store_id, reason, note, contact_email, created_at) VALUES
  ('${REPORT}', '${STORE}', 'counterfeit', 'Copies a known name.', 'visitor-90@example.test', now())
  ON CONFLICT (id) DO UPDATE SET closed_at = NULL, closed_by_id = NULL, contact_email = EXCLUDED.contact_email;
`;

/** docs/features/sites/abuse-controls.md: staff read a report, suspend the store from it, close the report, and lift the suspension. */
test("an admin reads a report about a store, suspends the store, closes the report, then lifts the suspension", async ({ page }) => {
  runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, SEED);
  await page.goto("/");
  await page.getByRole("link", { name: "Store reports", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Store reports" })).toBeVisible();

  const report = page.getByRole("row", { name: new RegExp(SLUG) });
  await expect(report).toContainText("Counterfeit, or copies a brand");
  await expect(report).toContainText("Copies a known name.");
  await expect(report).toContainText("visitor-90@example.test");

  // Suspend from the report, with a reason.
  await report.getByRole("button", { name: `Suspend: ${SLUG}` }).click();
  const dialog = page.getByRole("dialog", { name: `Suspend ${SLUG}?` });
  await dialog.getByLabel("Reason").fill("Imitates a known name");
  await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Suspended.");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(report.getByText("Suspended", { exact: true })).toBeVisible();
  await expect(report.getByRole("button", { name: `Suspend: ${SLUG}` })).toHaveCount(0);

  // Done with the report: it leaves the open list and is among the closed.
  const closed = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/close"));
  await report.getByRole("button", { name: `Close the report about ${SLUG}` }).click();
  expect((await closed).status()).toBe(200);
  await expect(report).toHaveCount(0);
  await page.getByLabel("Show").click();
  await page.getByRole("option", { name: "Closed" }).click();
  await expect(page.getByRole("row", { name: new RegExp(SLUG) })).toBeVisible();

  // The stores list has it as suspended, found by its address.
  await page.getByRole("link", { name: "Stores", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stores" })).toBeVisible();
  await page.getByLabel("Search").fill(SLUG);
  await page.getByRole("button", { name: "Search" }).click();
  const store = page.getByRole("row", { name: new RegExp(SLUG) });
  await expect(store).toContainText("Test Business 90");
  await expect(store.getByText("Suspended", { exact: true })).toBeVisible();

  await store.getByRole("button", { name: `Lift suspension: ${SLUG}` }).click();
  const lift = page.getByRole("dialog", { name: `Lift the suspension of ${SLUG}?` });
  await lift.getByLabel("Reason").fill("The owner changed the address");
  await lift.getByRole("button", { name: "Lift suspension", exact: true }).click();
  await expect(lift.getByRole("status")).toContainText("The suspension is lifted.");
  await lift.getByRole("button", { name: "Done" }).click();
  // Never published, so it is a draft again.
  await expect(store.getByText("Draft", { exact: true })).toBeVisible();
  await expect(store.getByRole("button", { name: `Suspend: ${SLUG}` })).toBeVisible();
});
