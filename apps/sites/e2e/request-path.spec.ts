import { expect, test } from "@playwright/test";
import { API_URL, INTERNAL_KEY, SERVER_URL, STORE_1, STORE_2, storeHost, storeUrl } from "./env";

/** The request path (docs/features/sites/request-path.md): from a store's host to its own page and its own data, and nowhere else. */
test.describe("a store's host", () => {
  test("leads to that store's page, and the store's segment never shows in the address", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug));
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
    expect(page.url()).toBe(storeUrl(STORE_1.slug));
    // A public store's page may be listed where this server lists stores (seo.spec.ts has the rest).
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");

    // Another store's host shows its own store: a cached page is never shared between stores.
    await page.goto(storeUrl(STORE_2.slug));
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_2.slug);
    // And the first store's page is still its own on a second visit, now served from the cache.
    const again = await page.goto(storeUrl(STORE_1.slug));
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
    expect(again?.headers()["x-nextjs-cache"]).toBe("HIT");
  });

  test("cannot reach another store's pages by writing its slug in the path", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug, `/${STORE_2.slug}`));
    expect(response?.status()).toBe(404);
    await expect(page.getByText(STORE_2.id)).toHaveCount(0);
  });

  test("shares one page with links that only say where a visitor came from", async ({ page }) => {
    const response = await page.goto(storeUrl(STORE_1.slug, "/?utm_source=test&fbclid=1"));
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
  });
});

test.describe("a host that is no store's", () => {
  test("gets 404: a slug no store has, the bare domain, and a first label that is no slug", async ({ page, request }) => {
    expect((await page.goto(storeUrl("test-store-9")))?.status()).toBe(404);
    // Asked for again, it is still 404 (remembered in the server, with no second lookup).
    expect((await page.goto(storeUrl("test-store-9")))?.status()).toBe(404);
    expect((await request.get(SERVER_URL)).status()).toBe(404);
    for (const host of ["my--shop.localhost:3101", "a.b.localhost:3101", "test-store-1.example.test", `${STORE_1.slug}.localhost.example.test`]) {
      expect((await request.get(SERVER_URL, { headers: { host } })).status(), host).toBe(404);
    }
    // The same request with a store's host is served: the header is what decides.
    expect((await request.get(SERVER_URL, { headers: { host: storeHost(STORE_1.slug) } })).status()).toBe(200);
  });
});

test.describe("the forward path", () => {
  test("a store's page reads its own store through its own host, whatever headers the browser adds", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    const answer = await page.evaluate(async (other) => {
      // A visitor claiming another store, and a key: neither is passed on.
      const res = await fetch("/api/store", { headers: { "x-orvistra-store-id": other, "x-orvistra-internal-key": "made-up-key-made-up-key-made-up-key" } });
      return { status: res.status, body: (await res.json()) as unknown, cache: res.headers.get("cache-control") };
    }, STORE_2.id);
    expect(answer).toEqual({ status: 200, body: { data: { ...STORE_1, host: null } }, cache: "no-store" });
  });

  test("the API's storefront routes refuse a caller without the key, and answer the sites app's", async ({ request }) => {
    const refused = await request.get(`${API_URL}/v1/storefront/store`, { headers: { "x-orvistra-store-id": STORE_1.id } });
    expect(refused.status()).toBe(401);
    expect(((await refused.json()) as { errorCode: string }).errorCode).toBe("unauthorized");
    const allowed = await request.get(`${API_URL}/v1/storefront/store`, { headers: { "x-orvistra-store-id": STORE_1.id, "x-orvistra-internal-key": INTERNAL_KEY } });
    expect(((await allowed.json()) as { data: unknown }).data).toEqual({ ...STORE_1, host: null });
  });

  test("limits a shopper per store, and another shopper is not held back", async ({ request }) => {
    const ask = (ip: string) => request.get(`${SERVER_URL}/api/store`, { headers: { host: storeHost(STORE_2.slug), "x-forwarded-for": ip } });
    const statuses = await Promise.all(Array.from({ length: 125 }, () => ask("203.0.113.7").then((res) => res.status())));
    expect(statuses.filter((status) => status === 200)).toHaveLength(120);
    expect(statuses.filter((status) => status === 429)).toHaveLength(5);
    expect((await ask("203.0.113.8")).status()).toBe(200);
  });
});
