import { expect, test } from "@playwright/test";

test("opens sign-in in English, with no language switch", async ({ page }) => {
  // The admin is English only (decided 2026-12-12), even for a browser that chose Arabic elsewhere.
  await page.addInitScript(() => window.localStorage.setItem("orvistra-locale", "ar"));
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to Orvistra Admin" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("button", { name: "Language" })).toHaveCount(0);
});
