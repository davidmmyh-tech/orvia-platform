import { expect, test } from "@playwright/test";
import { ADMIN_STATE_FILE } from "./env";

// Starts signed in as the first admin, without another sign-in (see ADMIN_STATE_FILE).
test.use({ storageState: ADMIN_STATE_FILE });

/** docs/features/billing/renewing-lines.md, Admin: the monthly prices of an extra workspace and a website. */
test("an admin sets the monthly price of an extra workspace, and the page shows it saved", async ({
  page,
}) => {
  await page.goto("/packages/add-ons");
  await expect(page.getByRole("heading", { level: 1, name: "Add-ons" })).toBeVisible();
  // Saved before (a retry, a second run): open the prices to change them.
  const edit = page.getByRole("button", { name: "Edit Prices" });
  const price = page.locator("#line-workspaces-egypt");
  await expect(edit.or(price).first()).toBeVisible();
  if (!(await price.isVisible())) await edit.click();

  await price.fill("199");
  await page.locator("#line-workspaces-global").fill("6");
  await page.getByRole("button", { name: /^(Save|Done)$/ }).click();
  await expect(page.getByText(/^Last saved /)).toBeVisible();
  await expect(page.getByText("Egypt (EGP): EGP 199 · Global (USD): $6")).toBeVisible();
  // The numbers to watch stand beside the prices.
  await expect(page.getByRole("group", { name: "Workspaces locked now" })).toBeVisible();
});
