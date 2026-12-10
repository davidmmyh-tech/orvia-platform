import { expect, test } from "@playwright/test";

test("opens the inbox and switches to Arabic without a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/approvals$/);
  await expect(page.getByRole("heading", { level: 1, name: "Approval inbox" })).toBeVisible();

  await page.getByRole("button", { name: "Language" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "صندوق الموافقات" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
