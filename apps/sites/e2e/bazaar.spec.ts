import { expect, test } from "@playwright/test";
import { BAZAAR_STORE, storeUrl } from "./env";

/** Adding to the cart without leaving the page (docs/features/commerce/storefront-catalog.md, "Added from a card"), in the template that does. */
const url = (path = "/") => storeUrl(BAZAAR_STORE.slug, path);

test.describe("a store in the Bazaar template", () => {
  test("adds a product with nothing to choose from its card, and stays on the page", async ({ page }) => {
    await page.goto(url("/products"));
    const cart = page.getByRole("banner").getByRole("link", { name: /^Cart/ });
    const add = page.getByRole("button", { name: "Add to cart: Test lamp" });
    await add.click();
    await expect(page.getByText("Added to your cart.")).toBeVisible();
    await expect(cart).toHaveText(/1/);
    await add.click();
    await expect(cart).toHaveText(/2/);
    await expect(page).toHaveURL(url("/products"));
    await page.getByRole("link", { name: "View cart" }).click();
    await expect(page).toHaveURL(url("/cart"));
    await expect(page.locator("main")).toContainText(/EGP\s300/);
  });

  test("asks a product's choices in a dialog: the price follows, what is refused is said there, and the choice is what is added", async ({ page }) => {
    await page.goto(url("/products"));
    const open = page.getByRole("link", { name: "Choose options: Test shirt" });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Test shirt" });
    await expect(dialog).toContainText(/EGP\s300/);
    await dialog.getByRole("button", { name: "Large" }).click();
    await expect(dialog).toContainText(/EGP\s350/);
    // A question the product asks is asked here too: nothing is sent without its answer.
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByText("Added to your cart.")).toHaveCount(0);
    await dialog.getByLabel("Name to print").fill("Test Name");
    await dialog.getByLabel("Quantity").fill("3");
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("There are not that many left.");
    await dialog.getByLabel("Quantity").fill("1");
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Added to your cart.")).toBeVisible();
    await expect(page).toHaveURL(url("/products"));
    await page.goto(url("/cart"));
    await expect(page.locator("main")).toContainText("Large");
    await expect(page.locator("main")).toContainText("Test Name");
    await expect(page.locator("main")).toContainText(/EGP\s350/);
  });

  test("closes the dialog on Escape and gives the focus back, and says when it cannot be opened", async ({ page }) => {
    await page.goto(url("/products"));
    const open = page.getByRole("link", { name: "Choose options: Test shirt" });
    await page.route("**/api/product?*", (route) => route.abort());
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("alert")).toContainText("We couldn't open this product here.");
    await page.unroute("**/api/product?*");
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog.getByRole("button", { name: "Small" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("keeps the shopper on a product's own page too", async ({ page }) => {
    await page.goto(url("/products/test-lamp-0a1b2e01"));
    await page.getByLabel("Quantity").fill("2");
    await page.locator("main").getByRole("button", { name: "Add to cart", exact: true }).click();
    await expect(page.getByText("Added to your cart.")).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: /^Cart/ })).toHaveText(/2/);
    await expect(page).toHaveURL(url("/products/test-lamp-0a1b2e01"));
  });

  test("works with no script: a card adds and shows the cart, or leads to the product", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(url("/products"));
    await page.getByRole("button", { name: "Add to cart: Test lamp" }).click();
    await expect(page).toHaveURL(url("/cart"));
    await page.goto(url("/products"));
    await page.getByRole("link", { name: "Choose options: Test shirt" }).click();
    await expect(page).toHaveURL(url("/products/test-shirt-0a1b2e02"));
    await context.close();
  });
});
