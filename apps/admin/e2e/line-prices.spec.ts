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
  const price = page.locator("#line-workspaces");
  await expect(edit.or(price).first()).toBeVisible();
  if (!(await price.isVisible())) await edit.click();

  await price.fill("199");
  await page.getByRole("button", { name: /^(Save|Done)$/ }).click();
  await expect(page.getByText(/^Last saved /)).toBeVisible();
  await expect(page.getByText("EGP 199", { exact: true })).toBeVisible();
  // The numbers to watch stand beside the prices.
  await expect(page.getByRole("group", { name: "Workspaces locked now" })).toBeVisible();
});

/** renewing-lines.md, Extra credits: one block size and its monthly price, the same for every package. */
test("an admin sets a block of extra credits: a price needs its size", async ({ page }) => {
  await page.goto("/packages/add-ons");
  const edit = page.getByRole("button", { name: "Edit Prices" });
  const price = page.locator("#line-aiCredits");
  await expect(edit.or(price).first()).toBeVisible();
  if (!(await price.isVisible())) await edit.click();

  await price.fill("99");
  await page.locator("#line-block-size").fill("");
  await page.getByRole("button", { name: /^(Save|Done)$/ }).click();
  await expect(page.getByText("A block with a price needs its size.")).toBeVisible();
  await page.locator("#line-block-size").fill("500");
  await page.getByRole("button", { name: /^(Save|Done)$/ }).click();
  await expect(page.getByText("EGP 99", { exact: true })).toBeVisible();
  await expect(page.getByText("Credits a month in a block")).toBeVisible();
});
