import { expect, test } from "@playwright/test";
import { PREVIEW_HOST, previewUrl, SERVER_URL, STORE_1, STORE_1_PREVIEW_TOKEN, STORE_2, storeHost, storeUrl } from "./env";

/**
 * A store in two languages, and what every store's site has (docs/features/sites/templates.md):
 * the default language at the root of its address and the other under its code, the announcement
 * line, the social links and the fonts this app hosts. Store 1 answers in English and Arabic,
 * English first; store 2 in Arabic only.
 */
test.describe("a store's languages", () => {
  test("has each language at its own address, with the document's language and direction, and a way between them", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/about"));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    // The same page in the other language is told to the browser and offered to the visitor.
    await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute("href", /\/ar\/about$/);
    const toArabic = page.getByRole("banner").getByRole("link", { name: "Language: العربية" });
    await expect(toArabic).toHaveAttribute("href", "/ar/about");
    await toArabic.click();

    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/ar/about"));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("من نحن");
    await expect(page).toHaveTitle("من نحن | Test Brand 1");
    // A text not written in Arabic shows the default language's, never nothing.
    await expect(page.getByText("Made in a test.")).toBeVisible();
    // Its links stay in Arabic, and the platform's own page is reached in Arabic too.
    await expect(page.getByTestId("store-footer").getByRole("link", { name: "الإبلاغ عن هذا المتجر" })).toHaveAttribute("href", "/ar/report");
    await page.getByRole("banner").getByRole("link", { name: "الرئيسية" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/ar"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("حقائب تدوم");
    await page.getByRole("banner").getByRole("link", { name: "اللغة: English" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bags that last");

    await page.goto(storeUrl(STORE_1.slug, "/ar/report"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("الإبلاغ عن هذا المتجر");
  });

  test("sends the default language's own code to the address without it, and has no page in a language the store lacks", async ({ request, page }) => {
    const ask = (slug: string, path: string) => request.get(`${SERVER_URL}${path}`, { headers: { host: storeHost(slug) }, maxRedirects: 0 });
    const moved = await ask(STORE_1.slug, "/en/about?size=2");
    expect(moved.status()).toBe(301);
    expect(moved.headers().location).toBe(storeUrl(STORE_1.slug, "/about?size=2"));
    expect((await ask(STORE_1.slug, "/en")).headers().location).toBe(storeUrl(STORE_1.slug));
    // Arabic is store 2's only language: its code leads to the root, and English is not there.
    expect((await ask(STORE_2.slug, "/ar/contact")).headers().location).toBe(storeUrl(STORE_2.slug, "/contact"));
    const response = await page.goto(storeUrl(STORE_2.slug, "/en/about"));
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("banner").getByRole("link", { name: /Language/ })).toHaveCount(0);
    // A path that is nothing in the other language is that language's own "not found".
    expect((await page.goto(storeUrl(STORE_1.slug, "/ar/products/chair")))?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    // A picture has one address: none under a language.
    expect((await ask(STORE_1.slug, "/ar/media/00000000-0000-4000-8000-0000000000f1")).status()).toBe(404);
  });

  test("shows each language of a preview under its token", async ({ page, request }) => {
    await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN, "/ar"));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("حقائب تدوم");
    await expect(page.getByRole("banner").getByRole("link", { name: "من نحن" })).toHaveAttribute("href", `/${STORE_1_PREVIEW_TOKEN}/ar/about`);
    const moved = await request.get(`${SERVER_URL}/${STORE_1_PREVIEW_TOKEN}/en/about`, { headers: { host: PREVIEW_HOST }, maxRedirects: 0 });
    expect(moved.status()).toBe(301);
    expect(moved.headers().location).toBe(previewUrl(STORE_1_PREVIEW_TOKEN, "/about"));
    // The address holds the token: a browser is told to keep nothing.
    expect(moved.headers()["cache-control"]).toBe("no-store");
  });
});

test.describe("what every store's site has", () => {
  test("shows the announcement line in the page's language, the social links, and a policy once written", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    await expect(page.getByRole("note", { name: "Announcement" })).toHaveText("Free delivery on test orders");
    const social = page.getByRole("navigation", { name: "Follow us" }).getByRole("link", { name: "Instagram" });
    await expect(social).toHaveAttribute("href", "https://www.instagram.com/test-brand-1");
    await expect(social).toHaveAttribute("target", "_blank");
    await page.goto(storeUrl(STORE_1.slug, "/ar"));
    await expect(page.getByRole("note", { name: "إعلان" })).toHaveText("توصيل مجاني لطلبات الاختبار");
    await page.goto(storeUrl(STORE_1.slug, "/policies/shipping"));
    await expect(page.getByText("Sent within two test days.")).toBeVisible();
    // A store that wrote neither shows neither.
    await page.goto(storeUrl(STORE_2.slug));
    await expect(page.getByRole("note")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "تابعنا" })).toHaveCount(0);
  });

  test("draws a chosen font from the files this app hosts", async ({ page }) => {
    const fonts: string[] = [];
    page.on("response", (response) => {
      if (/\.woff2?(\?|$)/.test(response.url())) fonts.push(new URL(response.url()).host);
    });
    await page.goto(storeUrl(STORE_1.slug));
    const title = page.getByRole("heading", { level: 1 });
    expect(await title.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^"?Cairo"?,/);
    expect(await page.evaluate(async () => (await document.fonts.ready).check('700 32px "Cairo"'))).toBe(true);
    // Fetched, and from the store's own host: nobody else learns of the visit.
    expect(fonts.length).toBeGreaterThan(0);
    expect(new Set(fonts)).toEqual(new Set([storeHost(STORE_1.slug)]));
  });
});
