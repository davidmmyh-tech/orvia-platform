import { expect, test } from "@playwright/test";
import { CATALOG, CUSTOM_PAGE, previewUrl, SERVER_URL, STORE_1, STORE_1_PREVIEW_TOKEN, storeHost, storeUrl } from "./env";

/**
 * A store's custom pages (docs/features/sites/custom-pages.md). Store 1 has one public page, in its
 * menu, whose own styles try to cover the header; and one that is still a draft (e2e/env.ts).
 */
const at = (path = "") => storeUrl(STORE_1.slug, `${path}/pages/${CUSTOM_PAGE.slug}`);

test("shows the page inside the store's header and footer, with what the store sells now", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(at());
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Winter sale | Test Brand 1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter at the test shop");
  await expect(page.getByRole("banner").getByRole("link", { name: "Winter sale" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("main")).toContainText(/Test tote.*EGP/s);
  // The products of the category it names: the pouch is in none.
  await expect(page.locator("main")).toContainText("Test backpack");
  await expect(page.locator("main")).not.toContainText("Test pouch");
  await expect(page.getByText("Powered by Orvistra")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://${STORE_1.slug}.localhost/pages/${CUSTOM_PAGE.slug}`);

  // Its product leads to the product's page. (Not pressed: this page's own cover lies over its own links.)
  await expect(page.locator("main").getByRole("link", { name: /Test backpack/ }).first()).toHaveAttribute("href", CATALOG.backpack.path);
  expect(errors).toEqual([]);
});

test("its styles stay in the page: the header is neither covered nor restyled", async ({ page }) => {
  await page.goto(at());
  // The page's own rule applies to the page.
  await expect(page.getByTestId("store-root").locator(".cp-cover")).toHaveCSS("position", "absolute");
  // A block of it is placed over the whole window; a press on the header still reaches the header.
  await page.getByRole("banner").getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
});

test("is right in Arabic: the language's own text and direction, at its own address", async ({ page }) => {
  await page.goto(at("/ar"));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("شتاء متجر الاختبار");
  await expect(page.getByRole("banner").getByRole("link", { name: "تخفيضات الشتاء" })).toHaveAttribute("href", `/ar/pages/${CUSTOM_PAGE.slug}`);
});

test("fits a phone without scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(at());
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("a draft is in the store's preview only, and an address nobody made is not found", async ({ page, request }) => {
  expect((await page.goto(storeUrl(STORE_1.slug, `/pages/${CUSTOM_PAGE.draftSlug}`)))?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("Nothing on this shelf");
  expect((await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN, `/pages/${CUSTOM_PAGE.draftSlug}`)))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not shown yet");
  const sitemap = await (await request.get(`${SERVER_URL}/sitemap.xml`, { headers: { host: storeHost(STORE_1.slug) } })).text();
  expect(sitemap).toContain(`/pages/${CUSTOM_PAGE.slug}<`);
  expect(sitemap).not.toContain(CUSTOM_PAGE.draftSlug);
});
