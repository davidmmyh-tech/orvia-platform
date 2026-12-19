import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test as setup } from "@playwright/test";
import { ADMIN_FILE, ADMIN_STATE_FILE, OWNER } from "./env";

/**
 * Runs before every other test, on the empty e2e database: first-time setup in the browser
 * (docs/features/first-time-setup.md). The admin it creates is the one the other tests use.
 */
setup("on an empty install, the owner creates the first admin and is signed in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { level: 1, name: "Set up Orvistra Admin" })).toBeVisible();
  // Locally there is no setup token to type.
  await expect(page.getByLabel("Setup token")).toHaveCount(0);

  await page.getByLabel("Your name").fill(OWNER.displayName);
  await page.getByLabel("Username").fill(OWNER.username);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByLabel("Confirm password").fill(OWNER.password);
  await page.getByRole("button", { name: "Create admin account" }).click();

  await expect(page).toHaveURL(/\/monitoring$/);
  await expect(page.getByRole("link", { name: "Staff" })).toBeVisible();

  mkdirSync(dirname(ADMIN_FILE), { recursive: true });
  writeFileSync(ADMIN_FILE, JSON.stringify({ username: OWNER.username, password: OWNER.password }));
  await page.context().storageState({ path: ADMIN_STATE_FILE });
});
