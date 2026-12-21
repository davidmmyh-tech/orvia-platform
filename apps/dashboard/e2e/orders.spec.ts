import { expect, test } from "./test";
import { openUserMenu, signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("a store's orders and sales (docs/features/commerce/orders.md, sales.md)", () => {
  test("an owner types in an order, approves and ships it, sees it in the sales, and reads it all in Arabic", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 82");

    // A store with an address, a pick-up and one priced, published product.
    await page.getByRole("link", { name: "Products", exact: true }).click();
    await page.getByRole("link", { name: "Set up your website" }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-82");
    await expect(page.getByText("This address is free.")).toBeVisible();
    const storeSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
    await page.getByRole("button", { name: "Save" }).click();
    expect((await storeSaved).status()).toBe(200);
    await page.getByRole("link", { name: "Products", exact: true }).click();

    await page.getByRole("link", { name: "Shipping" }).click();
    const ways = page.getByRole("region", { name: "Ways to get an order" });
    await ways.getByRole("button", { name: "Add a pick-up" }).click();
    const pickup = page.getByRole("dialog", { name: "New pick-up" });
    await pickup.getByLabel("Name in English").fill("Test pick-up");
    await pickup.getByLabel("Price").fill("0");
    await pickup.getByLabel("Pick-up address in English").fill("1 Test Street");
    const shippingSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/catalog/shipping"));
    await pickup.getByRole("button", { name: "Done" }).click();
    expect((await shippingSaved).status()).toBe(200);

    await page.getByRole("link", { name: "Products", exact: true }).click();
    await page.getByRole("button", { name: "Add your first product" }).click();
    const added = page.getByRole("dialog", { name: "Add a product" });
    await added.getByLabel("Name in English").fill("Test product 82");
    await added.getByRole("button", { name: "Add", exact: true }).click();
    const prices = page.getByRole("region", { name: "Price and stock" });
    await prices.getByRole("button", { name: "Edit This product" }).click();
    const variant = page.getByRole("dialog", { name: "Edit price and stock" });
    await variant.getByLabel("Price (EGP)", { exact: true }).fill("100");
    await variant.getByLabel("Cost to make (EGP)").fill("40");
    await variant.getByLabel("In stock", { exact: true }).fill("5");
    const priced = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("/variants/"));
    await variant.getByRole("button", { name: "Done" }).click();
    expect((await priced).status()).toBe(200);
    const published = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/publish"));
    await page.getByRole("button", { name: "Publish" }).click();
    expect((await published).status()).toBe(200);

    // No orders yet.
    await page.getByRole("link", { name: "Orders", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
    await expect(page.getByText("No orders yet. They appear here as soon as a shopper places one.")).toBeVisible();

    // An order typed in for a shopper who called: a phone the country doesn't use is refused first.
    await page.getByRole("button", { name: "Type an order" }).click();
    const typed = page.getByRole("dialog", { name: "Type an order" });
    await typed.getByLabel("Name", { exact: true }).fill("Test Shopper 82");
    await typed.getByLabel("Phone").fill("12");
    await typed.getByRole("combobox", { name: "Shipping way" }).click();
    await page.getByRole("option", { name: "Test pick-up" }).click();
    await typed.getByLabel("Find a product").fill("Test product 82");
    await typed.getByRole("button", { name: "Test product 82", exact: true }).click();
    await typed.getByRole("button", { name: "Add Test product 82" }).click();
    await typed.getByRole("spinbutton", { name: "Quantity of Test product 82" }).fill("2");
    await typed.getByRole("combobox", { name: "Where it came from" }).click();
    await page.getByRole("option", { name: "Instagram" }).click();
    await typed.getByRole("button", { name: "Add order" }).click();
    await expect(typed.getByText("Enter a phone number your store's country uses.")).toBeVisible();
    await typed.getByLabel("Phone").fill("010 1234 5682");
    await typed.getByRole("button", { name: "Add order" }).click();

    // The new order opens, waiting for approval; the nav counts it.
    await expect(page.getByLabel("1 orders to approve")).toBeVisible();
    await expect(page.getByText("Typed in")).toBeVisible();
    await expect(page.getByText("As you typed it in.")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Cost" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Total/ }).last()).toContainText(/200\.00/);

    const approved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/move"));
    await page.getByRole("button", { name: "Approve" }).click();
    expect((await approved).status()).toBe(204);
    await expect(page.getByLabel("1 orders to approve")).toHaveCount(0);

    await page.getByRole("button", { name: "Mark shipped" }).click();
    const ship = page.getByRole("dialog", { name: "Mark shipped" });
    await ship.getByLabel("Courier").fill("Test Courier");
    await ship.getByLabel("Tracking number").fill("TRK-82");
    const shipped = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/move"));
    await ship.getByRole("button", { name: "Mark shipped" }).click();
    expect((await shipped).status()).toBe(204);
    await expect(page.getByRole("button", { name: "Mark delivered" })).toBeVisible();
    await expect(page.getByText("TRK-82")).toBeVisible();
    const history = page.locator("ol").filter({ hasText: "Placed" });
    await expect(history).toContainText("Approved");
    await expect(history).toContainText("Shipped");

    // Stock left the shelf when the order was approved.
    await page.getByRole("link", { name: "Products", exact: true }).click();
    await expect(page.getByRole("row", { name: /Test product 82/ })).toContainText("3");

    // The sales page counts it, beside a period with nothing.
    await page.getByRole("link", { name: "Sales" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Sales" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Money" })).toBeVisible();
    await expect(page.getByText("Before: 0").first()).toBeVisible();

    // The revenue report has it under the channel the merchant said, and says it was typed.
    await page.getByRole("link", { name: "Revenue" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Revenue" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Not from a campaign" }).getByRole("row", { name: /Instagram/ })).toContainText(/Typed by you.*200\.00/);

    // The shoppers list has the one who ordered.
    await page.getByRole("link", { name: "Shoppers" }).click();
    await expect(page.getByRole("row", { name: /Test Shopper 82/ })).toBeVisible();

    // In Arabic, right to left.
    await openUserMenu(page);
    await page.getByRole("menuitem", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "المتسوّقون" })).toBeVisible();
    await page.getByRole("link", { name: "الطلبات", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "الطلبات" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Test Shopper 82/ })).toContainText("مشحون");
  });
});
