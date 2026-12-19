import { expect, test } from "@playwright/test";
import { runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL, INTERNAL_KEY, OLD_SLUG, SERVER_URL, STORE_1, storeHost, storeUrl, TOGGLED_STORE, UNAVAILABLE_STORE } from "./env";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };

/** What a visitor meets on a store that is not to be shown, and how a change reaches this app (docs/features/sites/publishing.md). */
test.describe("a store that is unavailable", () => {
  test("says so on every path with 503 and a time to come back, never indexed", async ({ page, request }) => {
    const response = await page.goto(storeUrl(UNAVAILABLE_STORE.slug));
    expect(response?.status()).toBe(503);
    expect(response?.headers()).toMatchObject({ "retry-after": "3600", "x-robots-tag": "noindex", "cache-control": "no-store" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This store is temporarily unavailable");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByText(UNAVAILABLE_STORE.id)).toHaveCount(0);

    expect((await page.goto(storeUrl(UNAVAILABLE_STORE.slug, "/products/chair")))?.status()).toBe(503);
    // Its data is not served either.
    expect((await request.get(`${SERVER_URL}/api/store`, { headers: { host: storeHost(UNAVAILABLE_STORE.slug) } })).status()).toBe(503);
  });

  test("in Arabic for a browser that asks for Arabic: right to left", async ({ browser }) => {
    const context = await browser.newContext({ locale: "ar-EG" });
    const page = await context.newPage();
    expect((await page.goto(storeUrl(UNAVAILABLE_STORE.slug)))?.status()).toBe(503);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("هذا المتجر غير متاح مؤقتًا");
    await context.close();
  });
});

test.describe("an address with no store", () => {
  test("gets a page that says so, with 404, in the browser's language", async ({ page, browser }) => {
    const response = await page.goto(storeUrl("test-store-8"));
    expect(response?.status()).toBe(404);
    expect(response?.headers()["x-robots-tag"]).toBe("noindex");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's no store at this address");

    const context = await browser.newContext({ locale: "ar-EG" });
    const arabic = await context.newPage();
    expect((await arabic.goto(storeUrl("test-store-8")))?.status()).toBe(404);
    await expect(arabic.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(arabic.getByRole("heading", { level: 1 })).toHaveText("لا يوجد متجر على هذا العنوان");
    await context.close();
  });
});

test.describe("an address a store gave up", () => {
  test("sends the visitor to the same page on the store's new address", async ({ request, page }) => {
    const moved = await request.get(`${SERVER_URL}/products/chair?size=m`, { headers: { host: storeHost(OLD_SLUG) }, maxRedirects: 0 });
    expect(moved.status()).toBe(301);
    expect(moved.headers().location).toBe(storeUrl(STORE_1.slug, "/products/chair?size=m"));

    await page.goto(storeUrl(OLD_SLUG));
    expect(page.url()).toBe(storeUrl(STORE_1.slug));
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
  });
});

test.describe("the API's call to forget a store", () => {
  const forget = (request: import("@playwright/test").APIRequestContext, key: string | null, host?: string) =>
    request.post(`${SERVER_URL}/api/revalidate`, {
      headers: { ...(key ? { "x-orvistra-internal-key": key } : {}), ...(host ? { host } : {}) },
      data: { storeId: TOGGLED_STORE.id, slugs: [TOGGLED_STORE.slug] },
    });

  test("needs the internal key, and is not reached through a store's host", async ({ request }) => {
    expect((await forget(request, null)).status()).toBe(401);
    expect((await forget(request, "made-up-key-made-up-key-made-up-key")).status()).toBe(401);
    expect((await forget(request, INTERNAL_KEY, storeHost(STORE_1.slug))).status()).toBe(404);
    const bad = await request.post(`${SERVER_URL}/api/revalidate`, { headers: { "x-orvistra-internal-key": INTERNAL_KEY }, data: { storeId: "not-an-id", slugs: [] } });
    expect(bad.status()).toBe(400);
  });

  test("the health check answers inside the server, and is not a path of any store", async ({ request }) => {
    const inside = await request.get(`${SERVER_URL}/api/health`);
    expect(inside.status()).toBe(200);
    expect(await inside.json()).toEqual({ status: "ok" });
    expect((await request.get(`${SERVER_URL}/api/health`, { headers: { host: storeHost(STORE_1.slug) } })).status()).toBe(404);
  });

  test("takes a store down at once, and brings it back at once", async ({ page, request }) => {
    expect((await page.goto(storeUrl(TOGGLED_STORE.slug)))?.status()).toBe(200);
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", TOGGLED_STORE.slug);

    // Unpublished in the database: this app still remembers the store, until it is told.
    runSql(stores, `UPDATE stores SET published_at = NULL WHERE id = '${TOGGLED_STORE.id}';`);
    expect((await page.goto(storeUrl(TOGGLED_STORE.slug)))?.status()).toBe(200);
    expect((await forget(request, INTERNAL_KEY)).status()).toBe(204);
    expect((await page.goto(storeUrl(TOGGLED_STORE.slug)))?.status()).toBe(404);
    await expect(page.getByText(TOGGLED_STORE.id)).toHaveCount(0);

    // Published again: remembered as no store, until it is told.
    runSql(stores, `UPDATE stores SET published_at = now() WHERE id = '${TOGGLED_STORE.id}';`);
    expect((await page.goto(storeUrl(TOGGLED_STORE.slug)))?.status()).toBe(404);
    expect((await forget(request, INTERNAL_KEY)).status()).toBe(204);
    expect((await page.goto(storeUrl(TOGGLED_STORE.slug)))?.status()).toBe(200);
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", TOGGLED_STORE.slug);
  });
});
