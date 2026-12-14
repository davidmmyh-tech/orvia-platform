import { expect, test } from "@playwright/test";
import { ADMIN_STATE_FILE } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

/** docs/features/files-and-storage.md, Admin. */
test("an admin opens file storage, sees its numbers, and starts the check", async ({ page }) => {
  await page.goto("/monitoring");
  await page.getByRole("link", { name: "File storage" }).click();
  await expect(page).toHaveURL(/\/storage$/);
  await expect(page.getByRole("heading", { level: 1, name: "File storage" })).toBeVisible();
  await expect(page.getByText("In use, thumbnails included")).toBeVisible();
  await expect(page.getByText("No workspace keeps a file yet.")).toBeVisible();
  // Nothing is stuck in a new install, so there is nothing to try again.
  await expect(page.getByRole("button", { name: "Try stuck removals again" })).toBeDisabled();

  // This suite runs no worker: the check is queued, and its run is covered by the API's tests.
  await page.getByRole("button", { name: "Run the check now" }).click();
  await expect(page.getByText("The check was started. Refresh in a moment for its result.")).toBeVisible();
});
