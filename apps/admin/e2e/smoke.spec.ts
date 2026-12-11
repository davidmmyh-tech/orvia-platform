import { expect, test } from "@playwright/test";

test("opens sign-in and switches to Arabic without a reload", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to Orvia Admin" })).toBeVisible();

  await page.getByRole("button", { name: "Language" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "تسجيل الدخول إلى إدارة أورفيا" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
