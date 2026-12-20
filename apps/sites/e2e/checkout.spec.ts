import { runSql } from "@orvistra/testing/e2e";
import { expect, test } from "@playwright/test";
import { API_DIR, CATALOG, E2E_DATABASE_URL, E2E_REDIS_URL, STORE_1, storeUrl } from "./env";

/**
 * A shopper's cart and a cash order on a store's pages (docs/features/commerce/checkout.md).
 * Store 1 has a courier (EGP 50, everywhere), a free pick-up and a number for orders through chat
 * (e2e/global-setup.ts). Each test is a new browser, so a new cart.
 */
test.describe("cart and checkout", () => {
  test("adds a product, places a cash order delivered to Cairo through the store's chat, and shows the order with its message", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByLabel("Quantity").fill("2");
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/cart"));
    await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Test tote" })).toBeVisible();
    await expect(page.locator("main")).toContainText(/EGP\s900/);

    await page.getByRole("link", { name: "Go to checkout" }).click();
    await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
    // Nothing typed: each field says what is missing, and nothing is placed.
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByText("Fill this in.").first()).toBeVisible();

    await page.getByLabel("Full name").fill("Test Shopper");
    await page.getByLabel("Mobile number").fill("010 1234 5678");
    await page.getByLabel("Email").fill("shopper-e2e-1@example.test");
    await page.getByLabel(/Courier/).check();
    await page.getByLabel("Governorate").selectOption("CAI");
    await page.getByLabel("Area").selectOption({ index: 1 });
    await page.getByLabel("Street, building and floor").fill("5 Test Street, floor 2");
    await expect(page.locator("section").filter({ hasText: "Your order" })).toContainText(/EGP\s950/);
    // The order is placed either way; through chat, the order page has the message to send.
    await page.getByRole("button", { name: "Order on WhatsApp" }).click();

    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    await expect(page).toHaveURL(/\/order\?ref=[A-Z0-9]{8}&token=/);
    const reference = new URL(page.url()).searchParams.get("ref")!;
    await expect(page.locator("main")).toContainText(reference);
    await expect(page.locator("main")).toContainText("Received");
    await expect(page.locator("main")).toContainText(/EGP\s950/);
    await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", new RegExp(`^https://wa\\.me/201000000001\\?text=.*${reference}`));
    // The shopper's phone and email are not on the page.
    expect(await page.content()).not.toMatch(/shopper-e2e-1@example\.test|201012345678/);
    // The cart is empty after the order.
    await page.goto(storeUrl(STORE_1.slug, "/cart"));
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
  });

  test("places an order on the website, and its page has no chat message", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await page.getByLabel("Full name").fill("Test Shopper Two");
    await page.getByLabel("Mobile number").fill("01112345678");
    await page.getByLabel("Email").fill("shopper-e2e-2@example.test");
    // The pick-up is the cheapest way, chosen first: no street address is asked.
    await expect(page.getByLabel(/Pick up/)).toBeChecked();
    await expect(page.getByLabel("Street, building and floor")).toHaveCount(0);
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    await expect(page.locator("main")).toContainText(/EGP\s450/);
    await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveCount(0);
  });

  test("the order's page follows it: each step with its time, then the courier and its number", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await page.getByLabel("Full name").fill("Test Shopper Three");
    await page.getByLabel("Mobile number").fill("01112345679");
    await page.getByLabel("Email").fill("shopper-e2e-3@example.test");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    // Only one step yet: no list of them.
    await expect(page.getByRole("heading", { name: "What happened so far" })).toHaveCount(0);
    const reference = new URL(page.url()).searchParams.get("ref")!;

    // What the merchant's approving and shipping leave on the order (commerce/orders.md).
    runSql(
      { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
      `UPDATE orders SET status = 'shipped', approved_at = placed_at, shipped_at = placed_at, courier = 'Test Courier', tracking_number = 'TRK-E2E-1' WHERE store_id = '${STORE_1.id}' AND reference = '${reference}';`,
    );
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your order", level: 1 })).toBeVisible();
    await expect(page.getByText("The store will contact you to confirm it.")).toHaveCount(0);
    const steps = page.getByRole("region", { name: "What happened so far" });
    await expect(steps.getByRole("listitem")).toHaveText([/Received/, /Confirmed/, /On its way/]);
    await expect(page.locator("dl").first()).toContainText("Test Courier");
    await expect(page.locator("dl").first()).toContainText("TRK-E2E-1");
  });

  test("changes and removes a line on the cart page with no script", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
    await page.getByLabel("Quantity of Test tote").fill("9");
    await page.getByRole("button", { name: "Update" }).click();
    // More than are left: the cart says so and keeps what it had.
    await expect(page.getByRole("alert")).toHaveText("There are not that many left.");
    await page.getByRole("button", { name: "Remove Test tote" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await context.close();
  });

  test("is in Arabic under the language's code", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, `/ar${CATALOG.tote.path}`));
    await page.getByRole("button", { name: "أضف إلى السلة" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/ar/cart"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "سلتك" })).toBeVisible();
    await page.getByRole("link", { name: "إتمام الطلب" }).click();
    await expect(page.getByRole("heading", { name: "إتمام الطلب" })).toBeVisible();
    // The cheapest way is chosen first: the pick-up, which needs no address.
    await expect(page.getByLabel(/استلام/)).toBeChecked();
    // A delivery asks for the address, from the list of governorates in Arabic.
    await page.getByLabel(/مندوب/).check();
    await expect(page.getByLabel("المحافظة")).toContainText("القاهرة");
  });
});
