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

/** Opens the settings form, whether the settings were saved before (a second run) or not. */
async function openForm(page: Page) {
  const change = page.getByRole("button", { name: "Change" });
  const cap = page.getByLabel("Daily cap (USD)");
  await expect(change.or(cap)).toBeVisible();
  if (await change.isVisible()) await change.click();
  await expect(cap).toBeVisible();
}

test("an admin chooses the model, sets the daily AI cap and a balance alert level; a low balance shows as an alert on every page until dismissed", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "AI", exact: true }).click();

  // The simulated provider holds $100: an alert level above it makes the next reading a low balance.
  await openForm(page);
  // The model is chosen from the provider's models; its prices are read on save.
  await page.getByRole("combobox", { name: "Text model" }).click();
  await expect(page.getByRole("option")).toHaveText(["Default (Simulated chat)", "Simulated chat (Orvia tests)", "Simulated pro"]);
  await page.getByRole("option", { name: "Simulated pro" }).click();
  await page.getByLabel("One credit covers (USD)").fill("0.0001");
  await page.getByLabel("Daily cap (USD)").fill("20");
  await page.getByLabel("Balance alert below (USD)").fill("200");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("group", { name: "Daily cap" })).toContainText("$20");
  await expect(page.getByText(/cap is not set/)).toBeHidden();
  await expect(page.getByText(/simulated, simulated-pro\./)).toBeVisible();
  await expect(page.getByText("Input", { exact: true }).locator("..")).toContainText("$1");
  await page.getByRole("button", { name: "Read prices now" }).click();
  await expect(page.getByText(/could not be read/)).toBeHidden();

  await page.getByRole("button", { name: "Read balance now" }).click();
  await expect(page.getByRole("group", { name: "Provider balance" })).toContainText("$100");
  const alerts = page.getByRole("region", { name: "Alerts" });
  await expect(alerts.getByText(/The AI provider balance is low: \$100\.00, below the alert level of \$200\.00/)).toBeVisible();

  // On every page, until dismissed.
  await page.getByRole("link", { name: "Feature flags" }).click();
  await expect(alerts.getByText(/The AI provider balance is low/)).toBeVisible();
  await alerts.getByRole("button", { name: /^Dismiss: The AI provider balance is low/ }).click();
  await expect(alerts).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(alerts).toBeHidden();
});
