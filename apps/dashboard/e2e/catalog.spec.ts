import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("a store's products (docs/features/commerce/catalog.md)", () => {
  test("an owner sets the stock rule, adds a product, prices it, writes a formatted section and publishes it", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 80");

    // A store with no address has no products yet: the page says what to do first.
    await page.getByRole("link", { name: "Products" }).click();
    await expect(page.getByText("Your store needs an address before it can have products.")).toBeVisible();
    await page.getByRole("link", { name: "Set up your website" }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-80");
    await expect(page.getByText("This address is free.")).toBeVisible();
    const storeSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
    await page.getByRole("button", { name: "Save" }).click();
    expect((await storeSaved).status()).toBe(200);

    // Every store sells in EGP: nothing to choose before the first product; the stock rule is the owner's.
    await page.getByRole("link", { name: "Products" }).click();
    await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
    await expect(page.getByText("No products yet")).toBeVisible();
    await page.getByRole("link", { name: "Catalog settings" }).click();
    const store = page.getByRole("region", { name: "Currency and stock" });
    await expect(store.getByText("Egyptian Pound (EGP)")).toBeVisible();
    await store.getByRole("button", { name: "Edit" }).click();
    await expect(store.getByRole("combobox", { name: "Currency" })).toHaveCount(0);
    await store.getByLabel("Low stock at").fill("3");
    await store.getByRole("button", { name: "Done" }).click();
    await expect(store.getByRole("button", { name: "Edit" })).toBeVisible();
    await expect(store.getByText("Egyptian Pound (EGP)")).toBeVisible();

    // A category, to put the product in.
    const categories = page.getByRole("region", { name: "Categories" });
    await categories.getByRole("button", { name: "Add a category" }).click();
    const categoryDialog = page.getByRole("dialog", { name: "Add a category" });
    await categoryDialog.getByLabel("Name in English").fill("Test category 80");
    await categoryDialog.getByRole("button", { name: "Done" }).click();
    await expect(categories.getByText("Test category 80")).toBeVisible();

    // A product starts from its name, as a draft that says what it still needs.
    await page.getByRole("link", { name: "All products" }).click();
    await page.getByRole("button", { name: "Add your first product" }).click();
    const added = page.getByRole("dialog", { name: "Add a product" });
    await added.getByLabel("Name in English").fill("Test product 80");
    await added.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Test product 80" })).toBeVisible();
    await expect(page.getByLabel("Status: Draft")).toBeVisible();
    await expect(page.getByText("a price on every variant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();

    // Its price, cost and stock: what is kept per unit is worked out, and 2 left is under the store's low mark.
    const prices = page.getByRole("region", { name: "Price and stock" });
    await prices.getByRole("button", { name: "Edit This product" }).click();
    const variant = page.getByRole("dialog", { name: "Edit price and stock" });
    await variant.getByLabel("Price (EGP)", { exact: true }).fill("120");
    await variant.getByLabel("Cost to make (EGP)").fill("40.5");
    await variant.getByLabel("In stock", { exact: true }).fill("2");
    const priced = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("/variants/"));
    await variant.getByRole("button", { name: "Done" }).click();
    expect((await priced).status()).toBe(200);
    await expect(prices.getByText("120.00")).toBeVisible();
    await expect(prices.getByText("79.50")).toBeVisible();
    await expect(prices.getByText("Low", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Status: Ready")).toBeVisible();

    await page.getByRole("checkbox", { name: "Test category 80" }).click();
    await expect(page.getByRole("checkbox", { name: "Test category 80" })).toBeChecked();

    // A formatted section, written in the editor: a heading and a line under it.
    const sections = page.getByRole("region", { name: "Formatted sections" });
    await sections.getByRole("button", { name: "Add a section" }).click();
    const section = page.getByRole("dialog", { name: "Add a section" });
    await section.getByLabel("Heading in English").fill("Care");
    await section.getByRole("button", { name: "Done" }).click();
    await expect(section.getByText("Write something in the section first.")).toBeVisible();
    await section.getByRole("textbox", { name: "Section text in English" }).click();
    await section.getByRole("button", { name: "Heading", exact: true }).click();
    await page.keyboard.type("How to care for it");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Wash cold.");
    const written = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/sections"));
    await section.getByRole("button", { name: "Done" }).click();
    const answer = await written;
    expect(answer.status()).toBe(200);
    // What was stored is the checked structure, never markup.
    const stored = (await answer.json()).data.sections[0].content.en;
    expect(stored.content.map((block: { type: string }) => block.type)).toEqual(["heading", "paragraph"]);
    await expect(sections.getByText("Care", { exact: true })).toBeVisible();

    const published = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/publish"));
    await page.screenshot({ path: testInfo.outputPath("product-page.png"), fullPage: true });
    await page.getByRole("button", { name: "Publish" }).click();
    expect((await published).status()).toBe(200);
    await expect(page.getByLabel("Status: On your store")).toBeVisible();

    // It is all still there after a reload, and the list shows it.
    await page.reload();
    await expect(page.getByLabel("Status: On your store")).toBeVisible();
    await sections.getByRole("button", { name: "Edit Care" }).click();
    await expect(page.getByRole("textbox", { name: "Section text in English" })).toContainText("Wash cold.");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("link", { name: "All products" }).click();
    const row = page.getByRole("row", { name: /Test product 80/ });
    await expect(row.getByLabel("Status: On your store")).toBeVisible();
    await expect(row.getByText("Low", { exact: true })).toBeVisible();
  });

  test("in Arabic: the products page reads right to left and says what to do first", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 81", "ar");
    await page.getByRole("link", { name: "المنتجات" }).click();
    await expect(page.getByText("متجرك محتاج عنوان قبل ما تضيف منتجات.")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("link", { name: "جهّز موقعك" })).toBeVisible();
  });
});
