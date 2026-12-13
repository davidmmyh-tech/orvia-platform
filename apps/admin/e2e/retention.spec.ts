import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_FILE } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(admin().username);
  await page.getByLabel("Password", { exact: true }).fill(admin().password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/monitoring$/);
}

test("an admin sees the retention rules and dry runs one: it counts, and the run is listed", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Data retention" }).click();
  await expect(page).toHaveURL(/\/retention$/);
  await expect(page.getByRole("heading", { level: 1, name: "Data retention" })).toBeVisible();

  const rule = page.getByRole("row", { name: /retention\.runs/ }).first();
  await expect(rule.getByText("Deleted 365 days after startedAt")).toBeVisible();

  // The count is the API's answer: nothing is old enough to go, and nothing is deleted.
  const answered = page.waitForResponse((response) => response.url().endsWith("/v1/admin/retention/rules/retention.runs/dry-run") && response.status() === 200);
  await rule.getByRole("button", { name: "Dry run retention.runs" }).click();
  await answered;
  await expect(rule.getByRole("status")).toHaveText("Would delete 0 rows");

  const history = page.getByRole("region", { name: "Recent runs" });
  const run = history.getByRole("row", { name: /retention\.runs/ }).first();
  await expect(run.getByText("Dry run", { exact: true })).toBeVisible();
  await expect(run.getByText("Would delete 0 rows")).toBeVisible();
  await expect(run.getByText("Staff", { exact: true })).toBeVisible();
});

test("pausing retention in feature flags shows on the retention page", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Feature flags" }).click();
  const flag = page.getByRole("row", { name: /Pause data retention/ });
  const toggle = flag.getByRole("switch");
  const startedOn = (await toggle.getAttribute("aria-checked")) === "true";
  if (!startedOn) {
    const saved = page.waitForResponse((response) => response.url().endsWith("/v1/admin/flags/retention_paused") && response.request().method() === "PUT");
    await toggle.click();
    await saved;
  }

  await page.getByRole("link", { name: "Data retention" }).click();
  await expect(page.getByText("Retention is paused")).toBeVisible();

  // Back as it was, so a second run starts the same.
  await page.getByRole("link", { name: "Pause or resume in feature flags" }).click();
  await expect(page).toHaveURL(/\/flags$/);
  if (!startedOn) {
    const saved = page.waitForResponse((response) => response.url().endsWith("/v1/admin/flags/retention_paused") && response.request().method() === "PUT");
    await page.getByRole("row", { name: /Pause data retention/ }).getByRole("switch").click();
    await saved;
  }
});
