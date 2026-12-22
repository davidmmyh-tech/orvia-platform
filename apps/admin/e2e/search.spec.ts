import { expect, test } from "@playwright/test";
import { ADMIN_STATE_FILE } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

test("an admin finds a page with Ctrl+K, a page under another one included, and goes there (decided 2026-12-21)", async ({ page }, testInfo) => {
  await page.goto("/cms");
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search the app" });
  await dialog.getByRole("combobox").fill("free");
  await expect(dialog.getByRole("option", { name: /Free account/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("search.png") });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/packages\/free$/);
  // The search button opens it too; what was chosen comes first next time.
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("group", { name: "Recent" }).getByRole("option", { name: /Free account/ })).toBeVisible();
});
