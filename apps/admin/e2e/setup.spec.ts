import { expect, test } from "@playwright/test";

// Runs after first-time setup (first-setup.setup.ts): staff exist, so setup is over for good.
test("once the first admin exists, setup is closed and sends you to sign-in", async ({ page }) => {
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in to Orvistra Admin" })).toBeVisible();
});
