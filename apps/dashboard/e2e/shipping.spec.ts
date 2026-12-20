import { expect, test } from "./test";
import { openUserMenu, signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("a store's shipping and orders (docs/features/commerce/checkout.md)", () => {
  test("an owner adds a delivery and the number for orders through chat, and sees them in Arabic", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 81");

    // A store's address and currency come first.
    await page.getByRole("link", { name: "Products" }).click();
    await page.getByRole("link", { name: "Set up your website" }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-81");
    await expect(page.getByText("This address is free.")).toBeVisible();
    const storeSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
    await page.getByRole("button", { name: "Save" }).click();
    expect((await storeSaved).status()).toBe(200);
    await page.getByRole("link", { name: "Products" }).click();
    await page.getByRole("link", { name: "Choose the currency" }).click();
    const store = page.getByRole("region", { name: "Currency and stock" });
    await expect(store.getByRole("combobox", { name: "Currency" })).toContainText("Egyptian Pound (EGP)");
    await store.getByRole("button", { name: "Done" }).click();
    await expect(store.getByRole("button", { name: "Edit" })).toBeVisible();

    // With no way, the store takes no orders, and the page says so.
    await page.getByRole("link", { name: "All products" }).click();
    await page.getByRole("link", { name: "Shipping" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Shipping and orders" })).toBeVisible();
    await expect(page.getByText("Your store takes no orders until it has a way to reach shoppers.", { exact: false })).toBeVisible();

    // A delivery everywhere, with its price and time.
    const ways = page.getByRole("region", { name: "Ways to get an order" });
    await ways.getByRole("button", { name: "Add a delivery" }).click();
    const dialog = page.getByRole("dialog", { name: "New delivery" });
    await dialog.getByLabel("Name in English").fill("Test courier");
    await dialog.getByLabel("Price").fill("50");
    await dialog.getByLabel("Delivery time in English").fill("2 to 4 days");
    await dialog.getByLabel("Everywhere in the country").check();
    const saved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/catalog/shipping"));
    await dialog.getByRole("button", { name: "Done" }).click();
    expect((await saved).status()).toBe(200);
    await expect(ways.getByText("Test courier")).toBeVisible();
    await expect(ways.getByText("Everywhere")).toBeVisible();
    await expect(page.getByText("Your store takes no orders until it has a way to reach shoppers.", { exact: false })).toHaveCount(0);

    // The number for orders through chat: one that is no Egyptian mobile is refused before it is sent.
    const chat = page.getByRole("region", { name: "Orders through chat" });
    await expect(chat.getByText("None")).toBeVisible();
    await chat.getByRole("button", { name: "Edit" }).click();
    await chat.getByLabel("Number").fill("12345");
    await chat.getByRole("button", { name: "Done" }).click();
    await expect(chat.getByText("Enter a mobile number your store's country uses.")).toBeVisible();
    await chat.getByLabel("Number").fill("010 1234 5678");
    const chatSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/catalog/shipping/order-chat"));
    await chat.getByRole("button", { name: "Done" }).click();
    expect((await chatSaved).status()).toBe(200);
    await expect(chat.getByRole("button", { name: "Edit" })).toBeVisible();

    // The same page in Arabic, right to left.
    await openUserMenu(page);
    await page.getByRole("menuitem", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "الشحن والطلبات" })).toBeVisible();
    const waysAr = page.getByRole("region", { name: "طرق استلام الطلب" });
    await expect(waysAr.getByText("Test courier")).toBeVisible();
    await expect(waysAr.getByText("كل مكان")).toBeVisible();
  });
});
