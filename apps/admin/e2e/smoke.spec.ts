import { expect, test } from "@playwright/test";

test("opens monitoring and switches to Arabic without a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/monitoring$/);
  await expect(page.getByRole("heading", { level: 1, name: "API health" })).toBeVisible();

  await page.getByRole("button", { name: "Language" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "حالة الواجهة البرمجية" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
