import { expect, test } from "@playwright/test";
import { SHOWCASE_STORE, storeUrl } from "./env";

/** A store in the one-product template (docs/features/sites/templates.md, "Showcase"): its home page is its first product, bought there. */
const url = (path = "/") => storeUrl(SHOWCASE_STORE.slug, path);

test.describe("a store in the Showcase template", () => {
  test("opens on its one product, and has no list of products", async ({ page }) => {
    await page.goto(url());
    // The settings it has in this template, not the ones it left in the other.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bowls for every day");
    await expect(page.getByText("Left behind")).toHaveCount(0);
    const buy = page.locator("#buy");
    await expect(buy.getByRole("heading", { name: "Make it yours" })).toBeVisible();
    await expect(buy.getByRole("heading", { name: "Test bowl" })).toBeVisible();
    await expect(buy).toContainText(/EGP\s250/);
    await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Products" })).toHaveCount(0);
    for (const path of ["/products", "/categories/kitchen", "/search?q=bowl"]) expect((await page.goto(url(path)))?.status(), path).toBe(404);
  });

  test("sells from its home page: a choice of glaze, the cart, the checkout and the order", async ({ page }) => {
    await page.goto(url());
    await page.locator("#buy").getByRole("link", { name: "Blue" }).click();
    // A choice is a parameter of the product's own page, which buys the same way.
    await expect(page).toHaveURL(new RegExp(`${SHOWCASE_STORE.bowl}\\?variant=`));
    await expect(page.locator("main")).toContainText(/EGP\s320/);
    await page.getByLabel("Quantity").fill("2");
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
    await expect(page.locator("main")).toContainText(/EGP\s640/);
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await page.getByLabel("Full name").fill("Test Shopper Eight");
    await page.getByLabel("Mobile number").fill("01112345688");
    await page.getByLabel("Email").fill("shopper-e2e-8@example.test");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    await expect(page.locator("main")).toContainText(/EGP\s640/);
  });

  test("has its other pages: a custom one in its menu, the policies, and a page for a wrong address", async ({ page }) => {
    await page.goto(url());
    await page.getByRole("link", { name: "Test gifts" }).click();
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Gifts from the shelf");
    // The page's own type, over the reset every page starts with; its live blocks keep the template's.
    expect(await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(26);
    await expect(page.locator("main").getByRole("heading", { name: "Test bowl" })).toBeVisible();
    await page.getByRole("contentinfo").getByRole("link", { name: /Returns/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Returns/);
    const lost = await page.goto(url("/no-such-page"));
    expect(lost?.status()).toBe(404);
    await expect(page.locator("main").getByRole("link", { name: "Back to the home page" })).toBeVisible();
    // What the platform puts on every store is here too.
    await expect(page.getByRole("link", { name: "Report this store" })).toBeVisible();
  });

  test("reads in Arabic, right to left, on a phone, with nothing wider than the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(url());
    await page.getByRole("link", { name: /العربية|Arabic/ }).click();
    await expect(page).toHaveURL(url("/ar"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("أطباق لكل يوم");
    for (const path of ["/ar", `/ar${SHOWCASE_STORE.bowl}`, "/ar/about", "/ar/contact"]) {
      await page.goto(url(path));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
    }
  });
});
