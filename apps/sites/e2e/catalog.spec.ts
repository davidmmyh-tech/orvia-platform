import { runSql } from "@orvistra/testing/e2e";
import { expect, test } from "@playwright/test";
import { API_DIR, CATALOG, DRAFT_STORE, E2E_DATABASE_URL, E2E_REDIS_URL, INTERNAL_KEY, SERVER_URL, STORE_1, STORE_1_PREVIEW_TOKEN, STORE_2, previewUrl, storeHost, storeUrl } from "./env";

/**
 * A store's catalog on its pages (docs/features/commerce/storefront-catalog.md): the products
 * list, a category, one product and the search, in the store's languages. Store 1 sells in EGP,
 * in English and Arabic; its catalog is in e2e/env.ts.
 */
const ORIGIN_1 = `https://${STORE_1.slug}.localhost`;
const data = async (page: import("@playwright/test").Page) => (await page.locator('script[type="application/ld+json"]').allTextContents()).map((block) => JSON.parse(block) as Record<string, unknown>);

test.describe("a product's page", () => {
  test("shows its variants, the chosen one's price and stock state, and says the same to a search engine", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Test tote");
    await expect(page).toHaveTitle("Test tote | Test Brand 1");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "A canvas tote for tests.");
    // The first variant that can be bought is the one shown.
    const size = page.getByRole("group", { name: "Size" });
    await expect(size.getByRole("link", { name: "Small" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator("main")).toContainText(/EGP\s450/);
    // The chosen variant can be added to the cart.
    await expect(page.getByRole("button", { name: "Add to cart" })).toBeEnabled();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN_1}${CATALOG.tote.path}`);
    await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute("href", `${ORIGIN_1}/ar${CATALOG.tote.path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");

    const [product, trail] = await data(page);
    expect(product).toMatchObject({ "@type": "Product", name: "Test tote", url: `${ORIGIN_1}${CATALOG.tote.path}`, brand: { name: "Test Brand 1" } });
    expect(product!.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "400.00", highPrice: "450.00", priceCurrency: "EGP", availability: "https://schema.org/InStock" });
    expect(trail).toMatchObject({ "@type": "BreadcrumbList", itemListElement: [{ name: "Products", item: `${ORIGIN_1}/products` }, { name: "Bags", item: `${ORIGIN_1}/categories/bags` }, { name: "Test tote" }] });
    // What only the merchant knows is nowhere in the page.
    expect(await page.content()).not.toMatch(/20000|"cost"|"sku"|"stock"/);

    // Another size is the same page with that choice: its price, that it is sold out, and still the product's one address.
    await size.getByRole("link", { name: "Large" }).click();
    await expect(page).toHaveURL(new RegExp(`variant=${CATALOG.tote.large}$`));
    await expect(page.locator("main")).toContainText(/EGP\s400/);
    await expect(page.locator("main s")).toContainText(/EGP\s500/);
    await expect(page.getByRole("button", { name: "Out of stock" })).toBeDisabled();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN_1}${CATALOG.tote.path}`);
    expect((await data(page))[0]!.offers).toMatchObject({ "@type": "Offer", price: "400.00", availability: "https://schema.org/OutOfStock" });
  });

  test("draws a formatted section, leads back by its trail and offers others from its category", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await expect(page.getByRole("heading", { name: "Care" })).toBeVisible();
    await expect(page.getByRole("link", { name: "returns", exact: true })).toHaveAttribute("href", "/policies/returns");
    await expect(page.getByRole("heading", { name: "You may also like" })).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: /Test backpack/ })).toHaveAttribute("href", CATALOG.backpack.path);
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
    await page.getByRole("navigation", { name: "You are here" }).getByRole("link", { name: "Bags" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/categories/bags"));
  });

  test("is in Arabic under the language's code, with prices written as Arabic writes them", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, `/ar${CATALOG.tote.path}`));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("h1")).toHaveText("حقيبة قماشية");
    await expect(page.getByRole("group", { name: "المقاس" }).getByRole("link", { name: "صغير" })).toHaveAttribute("href", `/ar${CATALOG.tote.path}?variant=${CATALOG.tote.small}`);
    await expect(page.locator("main")).toContainText("٤٥٠");
    await expect(page.getByRole("button", { name: "ضيف للسلة" })).toBeEnabled();
    // The section has no Arabic text of its own: the store's default language is shown, never an empty place.
    await expect(page.getByRole("heading", { name: "العناية" })).toBeVisible();
  });

  test("is found by its key under an old name, and is not there when it is not published or made up", async ({ page, request }) => {
    const moved = await request.get(`${SERVER_URL}/products/old-name-0a1b2c3d`, { headers: { host: storeHost(STORE_1.slug) }, maxRedirects: 0 });
    expect(moved.status()).toBe(308);
    expect(moved.headers().location).toBe(CATALOG.tote.path);

    for (const path of [CATALOG.hidden.path, "/products/test-tote-ffffffff", "/categories/made-up"]) {
      const response = await page.goto(storeUrl(STORE_1.slug, path));
      expect(response?.status(), path).toBe(404);
      // The store's own "not found" page, in its look.
      await expect(page.locator("h1"), path).toHaveText("Nothing on this shelf");
      await expect(page.getByTestId("store-root"), path).toHaveAttribute("data-store", STORE_1.slug);
      // The framework adds its own "noindex" to an answer that is not found, after the page's.
      await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute("content", "noindex, nofollow");
    }
    // The place these pages have inside the app is no address.
    expect((await request.get(`${SERVER_URL}/-/catalog/products`, { headers: { host: storeHost(STORE_1.slug) } })).status()).toBe(404);
  });

  test("shows a new price once the store's pages are cleared", async ({ page, request }) => {
    const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
    // What a save in the dashboard does: the catalog changes, and the API tells this app to forget the store.
    const save = async (price: number) => {
      runSql(stores, `UPDATE product_variants SET price = ${String(price)} WHERE id = '${CATALOG.pouch.variant}';`);
      const cleared = await request.post(`${SERVER_URL}/api/revalidate`, { headers: { "x-orvistra-internal-key": INTERNAL_KEY }, data: { storeId: STORE_1.id, slugs: [STORE_1.slug] } });
      expect(cleared.ok()).toBe(true);
    };
    // From a known price: what this app kept of an earlier run outlives the run for a few minutes.
    await save(10000);
    await page.goto(storeUrl(STORE_1.slug, CATALOG.pouch.path));
    await expect(page.locator("main")).toContainText(/EGP\s100/);
    await save(12500);
    await page.reload();
    await expect(page.locator("main")).toContainText(/EGP\s125/);
  });
});

test.describe("a list of products", () => {
  test("the store's menu and home page lead to its products", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    await expect(page.getByRole("heading", { name: "Our products" })).toBeVisible();
    // The featured one comes first.
    await expect(page.locator("#main li a[href^='/products/']").first()).toHaveAttribute("href", CATALOG.tote.path);
    await page.getByRole("banner").getByRole("link", { name: "Products" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/products"));
    await expect(page.locator("h1")).toHaveText("Products");
    await expect(page.locator("main")).toContainText("3 products");
    await expect(page.locator("main")).not.toContainText("Test hidden");
    // A store that shows nothing has no way to an empty list.
    await page.goto(storeUrl(STORE_2.slug));
    await expect(page.getByRole("banner").getByRole("link", { name: "المنتجات" })).toHaveCount(0);
  });

  test("a category is sorted and narrowed by links and a form, and only its plain address is listed", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/categories/bags"));
    await expect(page.locator("h1")).toHaveText("Bags");
    await expect(page).toHaveTitle("Bags | Test Brand 1");
    await expect(page.locator("main")).toContainText("2 products");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
    expect((await data(page))[0]).toMatchObject({ "@type": "BreadcrumbList" });
    const cards = page.locator("main ul.grid > li");
    // Its variants sell at different prices: the lowest is shown, said as such.
    await expect(cards.first()).toContainText(/From\s*EGP\s400/);

    await page.getByRole("navigation", { name: "Sort by" }).getByRole("link", { name: "Price: high to low" }).click();
    await expect(page).toHaveURL(/sort=price_desc/);
    await expect(cards.first()).toContainText("Test backpack");
    // A way of looking at the list is not another page to list: it names the category. The sort
    // was drawn in place; what a search engine reads is the address loaded on its own.
    await page.goto(page.url());
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN_1}/categories/bags`);

    await page.getByLabel("From").fill("1000");
    await page.getByRole("button", { name: "Apply" }).click();
    // The form keeps what the list already had.
    await expect(page).toHaveURL(/sort=price_desc&priceMin=1000/);
    await expect(cards).toHaveCount(1);
    await expect(page.locator("main")).toContainText("1 product");
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/categories/bags"));
    await expect(cards).toHaveCount(2);
  });

  test("a search finds a product by a misspelt word, and an Arabic title in Arabic", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/products"));
    await page.getByRole("searchbox", { name: "Search products" }).fill("bakpack");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/search?q=bakpack"));
    await expect(page.locator("main ul.grid > li")).toHaveCount(1);
    await expect(page.locator("main")).toContainText("Test backpack");
    await expect(page.locator("main")).toContainText("1 result for “bakpack”");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");

    await page.goto(storeUrl(STORE_1.slug, `/ar/search?q=${encodeURIComponent("ظهر")}`));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("main ul.grid > li")).toHaveCount(1);
    await expect(page.locator("main")).toContainText("حقيبة ظهر");

    await page.goto(storeUrl(STORE_1.slug, "/search?q=b"));
    await expect(page.locator("main")).toContainText("Type at least two letters to search.");
    await page.goto(storeUrl(STORE_1.slug, "/search?q=nothing-like-this"));
    await expect(page.locator("main")).toContainText("No product matches your search.");
  });
});

test.describe("the catalog beside the store's pages", () => {
  test("the sitemap lists its products and categories, and robots.txt closes the search", async ({ request }) => {
    const sitemap = await (await request.get(`${SERVER_URL}/sitemap.xml`, { headers: { host: storeHost(STORE_1.slug) } })).text();
    for (const path of ["/products", "/ar/products", "/categories/bags", CATALOG.tote.path, `/ar${CATALOG.tote.path}`, CATALOG.backpack.path]) expect(sitemap, path).toContain(`<loc>${ORIGIN_1}${path}</loc>`);
    expect(sitemap).not.toContain("test-hidden");
    expect(await (await request.get(`${SERVER_URL}/sitemap.xml`, { headers: { host: storeHost(STORE_2.slug) } })).text()).not.toContain("/products");
    const robots = await (await request.get(`${SERVER_URL}/robots.txt`, { headers: { host: storeHost(STORE_1.slug) } })).text();
    for (const name of ["search", "cart", "checkout", "account", "orders"]) expect(robots, name).toMatch(new RegExp(`^(Disallow: /${name}|User-agent: \\*\\nDisallow: /)$`, "m"));
  });

  test("a preview shows the catalog too, with every link inside the preview", async ({ page }) => {
    await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN, "/products"));
    await expect(page.getByTestId("preview-banner")).toBeVisible();
    await expect(page.locator("main")).toContainText("3 products");
    await page.locator("main").getByRole("link", { name: /Test tote/ }).click();
    await expect(page).toHaveURL(previewUrl(STORE_1_PREVIEW_TOKEN, CATALOG.tote.path));
    await expect(page.locator("h1")).toHaveText("Test tote");
    await expect(page.getByRole("group", { name: "Size" }).getByRole("link", { name: "Large" })).toHaveAttribute("href", `/${STORE_1_PREVIEW_TOKEN}${CATALOG.tote.path}?variant=${CATALOG.tote.large}`);
    // A draft with no product shows its template's samples in the preview, and says so (sites/editor.md).
    await page.goto(previewUrl(DRAFT_STORE.previewToken, "/products"));
    await expect(page.getByText("Your store has no products yet: these are samples, to see every page. Nobody else sees them.")).toBeVisible();
    const missing = await page.goto(previewUrl(STORE_1_PREVIEW_TOKEN, "/products/test-tote-ffffffff"));
    expect(missing?.status()).toBe(404);
    await expect(page.getByTestId("preview-banner")).toBeVisible();
  });
});

test("a person's search that finds nothing is counted for the merchant's sales page; a robot's is not", async ({ browser }) => {
  const kept = (words: string, rows: number) => runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, `DO $$ BEGIN IF (SELECT count(*) FROM store_missed_searches WHERE store_id = '${STORE_1.id}' AND words = '${words}') <> ${String(rows)} THEN RAISE EXCEPTION 'not what is kept'; END IF; END $$;`);
  const search = async (userAgent: string, words: string) => {
    const context = await browser.newContext({ userAgent });
    const page = await context.newPage();
    await page.goto(storeUrl(STORE_1.slug, `/search?q=${encodeURIComponent(words)}`));
    await expect(page.locator("main")).toContainText("No product matches your search.");
    await context.close();
  };
  await search("Testbot/1.0", "robot zeppelin");
  await search("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36", "Quilted  zeppelin");
  await expect(() => kept("quilted zeppelin", 1)).toPass({ timeout: 10_000 });
  kept("robot zeppelin", 0);
});
