import { expect, test } from "./test";
import { API_PORT } from "./env";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** The simulated model answers with what it was told, so the person's words carry the draft it is to make. */
const saying = (answer: object, more: string) => `${JSON.stringify(answer)} ${more}`;

async function storeWithCurrency(page: import("@playwright/test").Page, slug: string) {
  await page.getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "Set up your website" }).click();
  await page.getByLabel("Address", { exact: true }).fill(slug);
  await expect(page.getByText("This address is free.")).toBeVisible();
  const storeSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
  await page.getByRole("button", { name: "Save" }).click();
  expect((await storeSaved).status()).toBe(200);
  await page.getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "Choose the currency" }).click();
  const store = page.getByRole("region", { name: "Currency and stock" });
  await store.getByRole("button", { name: "Done" }).click();
  await expect(store.getByRole("button", { name: "Edit" })).toBeVisible();
  await page.getByRole("link", { name: "All products" }).click();
}

test.describe("the Store manager (docs/features/commerce/store-manager.md)", () => {
  test("an owner says what a product is, reviews the draft with the price they wrote, and approves it as a draft product", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 83");
    await storeWithCurrency(page, "test-store-83");

    // The Store manager writes from the brief: with none it says so, and nothing is started.
    const early = page.getByRole("region", { name: "Your Store manager" });
    await early.getByRole("button", { name: "Add products with your team" }).click();
    const refused = page.getByRole("dialog", { name: "Add products with your team" });
    await refused.getByLabel("What is this product?").fill("A test bag");
    await refused.getByRole("button", { name: "Done" }).click();
    await refused.getByRole("button", { name: "Ask your Store manager" }).click();
    await expect(refused.getByText(/Finish preparing this workspace first/)).toBeVisible();
    await refused.getByRole("button", { name: "Cancel" }).click();
    await prepareWorkspace(page);

    const card = page.getByRole("region", { name: "Your Store manager" });
    await card.getByRole("button", { name: "Add products with your team" }).click();
    const asking = page.getByRole("dialog", { name: "Add products with your team" });
    // Nothing said and no picture: there is nothing to prepare a product from.
    await asking.getByRole("button", { name: "Done" }).click();
    await expect(asking.getByText("Say what the product is, or add a picture of it.")).toBeVisible();
    await asking.getByLabel("What is this product?").fill(saying({ title: { en: "Test tote 81", ar: "حقيبة تجريبية 81" }, description: { en: "A test bag.", ar: "" }, price: 250, stock: 7 }, "250 EGP and 7 in stock"));
    await asking.getByRole("button", { name: "Done" }).click();
    const asked = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/catalog/drafts"));
    await asking.getByRole("button", { name: "Ask your Store manager" }).click();
    expect((await asked).status()).toBe(201);

    // The worker prepares it; the card says when it is ready.
    await expect(card.getByText("Ready for you to review.")).toBeVisible({ timeout: 30_000 });
    await card.getByRole("button", { name: /^Review / }).click();
    const review = page.getByRole("dialog", { name: "Review this product" });
    await expect(review.getByText("250.00")).toBeVisible();
    await expect(review.getByText("7", { exact: true })).toBeVisible();
    await expect(review.getByText("Test tote 81", { exact: true })).toBeVisible();
    await expect(review.getByText(/Credits used so far: \d+\./)).toBeVisible();

    // Approving adds the product with those numbers, and does not put it on the store.
    const approved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/approve"));
    await review.getByRole("button", { name: "Approve and add the product" }).click();
    expect((await approved).status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Test tote 81" })).toBeVisible();
    await expect(page.getByLabel("Status: On your store")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Price and stock" }).getByText("250.00")).toBeVisible();

    // On the product's own page the card offers to prepare it, and has nothing waiting.
    await expect(page.getByRole("region", { name: "Your Store manager" }).getByRole("button", { name: "Prepare this product" })).toBeEnabled();
  });

  test("in Arabic: the card and its asking form read right to left", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 84", "ar");
    // The store and its currency are set through the API: their own screens are covered in English and Arabic elsewhere.
    const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    const refused = await page.evaluate(
      async ({ base }) => {
        await fetch(new URL("/v1/csrf", base), { credentials: "include" });
        const token = decodeURIComponent(/(?:^|; )orvistra_csrf=([^;]+)/.exec(document.cookie)?.[1] ?? "");
        const put = async (path: string, body: object) => {
          const response = await fetch(`${base}${path}`, { method: "PUT", credentials: "include", headers: { "content-type": "application/json", "x-csrf-token": token }, body: JSON.stringify(body) });
          return response.ok ? [] : [`PUT ${path}: ${String(response.status)}`];
        };
        return [...(await put("/store", { slug: "test-store-84", country: "EG", languages: ["en", "ar"], defaultLanguage: "en" })), ...(await put("/catalog", { currency: "EGP" }))];
      },
      { base: `http://localhost:${String(API_PORT)}/v1/workspaces/${workspaceId}` },
    );
    expect(refused).toEqual([]);
    await page.getByRole("link", { name: "المنتجات" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const card = page.getByRole("region", { name: "مدير متجرك" });
    await card.getByRole("button", { name: "أضف منتجات مع فريقك" }).click();
    await expect(page.getByRole("dialog", { name: "أضف منتجات مع فريقك" }).getByLabel("ما هذا المنتج؟")).toBeVisible();
  });
});
