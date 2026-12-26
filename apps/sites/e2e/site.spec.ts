import { expect, test } from "@playwright/test";
import { DRAFT_STORE, previewUrl, SERVER_URL, STORE_1, STORE_1_PREVIEW_TOKEN, STORE_2, storeHost, storeUrl, UNAVAILABLE_STORE } from "./env";

/** Set to a folder to keep pictures of the pages, to look at the design. */
const SHOTS = process.env.SITES_SHOTS_DIR;
const shot = async (page: import("@playwright/test").Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

/** A store's site (docs/features/sites/templates.md): its template's pages, from its own settings and facts. */
test.describe("a store's site", () => {
  test("is drawn from its settings, its brief and its brand colours", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug));
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page).toHaveTitle("Test Brand 1");
    // What the merchant wrote, then the brief where they wrote nothing, then the template's own defaults.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
    await expect(page.getByText("Handmade test bags for people who test.").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Why choose us" })).toBeVisible();
    await expect(page.getByText("Made in a test.")).toBeVisible();
    // The brand kit's colours are the store's look.
    const root = page.getByTestId("store-root");
    expect(await root.evaluate((el) => getComputedStyle(el).getPropertyValue("--s-main"))).toBe("#0A7F5B");
    expect(await page.getByRole("link", { name: "Get in touch" }).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(10, 127, 91)");
    await shot(page, "home-en");

    // Its pages link to each other on its own host.
    await page.getByRole("banner").getByRole("link", { name: "About" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/about"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About us");
    await expect(page).toHaveTitle("About | Test Brand 1");
    await page.getByRole("banner").getByRole("link", { name: "Contact" }).click();
    await expect(page.getByRole("link", { name: "instagram.com/test-brand-1" })).toHaveAttribute("href", "https://www.instagram.com/test-brand-1");
    // One WhatsApp: the number in the business's details, not the brief's channel as well.
    await expect(page.getByRole("link", { name: "+20 111 222 3334" })).toBeVisible();
    await expect(page.getByText("+20 100 000 0000")).toHaveCount(0);
    await shot(page, "contact-en");
    await page.getByRole("link", { name: "Returns and refunds" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/policies/returns"));
    await expect(page.getByText("This policy has not been written yet.")).toBeVisible();
    // The platform's footer is on every page, after the store's own.
    await expect(page.getByTestId("store-footer").getByRole("link", { name: "Report this store" })).toHaveAttribute("href", "/report");
  });

  test("is a complete site with nothing saved, in the store's language and direction", async ({ page }) => {
    await page.goto(storeUrl(STORE_2.slug));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test Business 2");
    await expect(page.getByRole("banner").getByRole("link", { name: "إحنا مين" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "ليه تختارنا" })).toBeVisible();
    await expect(page.getByTestId("store-footer")).toContainText("بلّغ عن المتجر ده");
    await shot(page, "home-ar");
  });

  test("answers an address it has no page at with its own page and a real 404", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug, "/products/no-such-thing"));
    expect(response?.status()).toBe(404);
    // The store's page, in its template: its header, its own title, the way home.
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
    await expect(page.getByRole("banner").getByRole("link", { name: "Test Brand 1" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing on this shelf");
    await expect(page).toHaveTitle("This page doesn't exist | Test Brand 1");
    await shot(page, "not-found-en");
    await page.getByRole("link", { name: "Back to the home page" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug));

    // Any other made-up address is the same page; a store that wrote nothing says it in the platform's words, in its language.
    expect((await page.goto(storeUrl(STORE_1.slug, "/policies/cookies")))?.status()).toBe(404);
    expect((await page.goto(storeUrl(STORE_2.slug, "/nothing")))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("الصفحة دي مش موجودة");
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_2.slug);
  });

  test("serves no picture a store does not show", async ({ request }) => {
    for (const path of ["/media/00000000-0000-4000-8000-00000000dead", "/media/not-an-id", "/media"]) {
      const res = await request.get(`${SERVER_URL}${path}`, { headers: { host: storeHost(STORE_1.slug) } });
      expect(res.status(), path).toBe(404);
    }
  });
});

test.describe("a store's site in its preview", () => {
  test("is the same site, and its links stay inside the preview", async ({ page }) => {
    await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN));
    await expect(page.getByTestId("preview-banner")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
    await page.getByRole("banner").getByRole("link", { name: "About" }).click();
    await expect(page).toHaveURL(previewUrl(STORE_1_PREVIEW_TOKEN, "/about"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About us");
    await page.getByRole("banner").getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(previewUrl(STORE_1_PREVIEW_TOKEN));
    // Nothing is sent from a preview: the words are there, the link is not.
    await expect(page.getByTestId("store-footer")).toContainText("Report this store");
    await expect(page.getByTestId("store-footer").getByRole("link")).toHaveCount(0);

    // An address with no page, the report page included, is the store's own "not found".
    for (const path of ["/nothing", "/report"]) {
      expect((await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN, path)))?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing on this shelf");
    }
  });
});

/** Where no store's own page can be shown, the page is the platform's (docs/features/sites/publishing.md). */
test.describe("the platform's own pages", () => {
  test("answer a preview link that does not work, a store that is not published and one whose plan ended", async ({ page }) => {
    // The preview address opened with no link, and with a link nobody has.
    for (const url of [previewUrl("").replace(/\/$/, ""), previewUrl("e2e-preview-token-not-real-00000000000000ZZ")]) {
      expect((await page.goto(url))?.status(), url).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("This preview link doesn't work");
      await expect(page.getByText("Orvistra", { exact: true })).toBeVisible();
      await expect(page.getByTestId("store-root")).toHaveCount(0);
    }
    await shot(page, "notice-preview");

    // Set up and never published: there is no store at its address.
    expect((await page.goto(storeUrl(DRAFT_STORE.slug)))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's no store at this address");
    await expect(page.getByText("Orvistra", { exact: true })).toBeVisible();

    // Published, and its workspace no longer has a website: it says so, and that it may come back.
    const response = await page.goto(storeUrl(UNAVAILABLE_STORE.slug, "/about"));
    expect(response?.status()).toBe(503);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This store is temporarily unavailable");
    await expect(page.getByText("Orvistra", { exact: true })).toBeVisible();
    await shot(page, "notice-unavailable");
  });
});
