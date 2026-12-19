import { runSql } from "@orvistra/testing/e2e";
import { expect, test } from "@playwright/test";
import { API_DIR, DRAFT_STORE, E2E_DATABASE_URL, E2E_REDIS_URL, PREVIEW_HOST, previewUrl, SERVER_URL, STORE_1, storeHost, storeUrl } from "./env";


/** The preview (docs/features/sites/preview.md): a draft store, shown to whoever holds its link, for looking only. */
test.describe("a store's preview link", () => {
  test("shows the draft to a visitor who is signed in nowhere, and the draft has no public host", async ({ page }) => {
    const response = await page.goto(previewUrl(DRAFT_STORE.previewToken));
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId("preview-banner")).toBeVisible();
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", DRAFT_STORE.slug);

    // Never indexed, never kept, and the address is told to no other site.
    const headers = response!.headers();
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["x-nextjs-cache"]).toBeUndefined();

    // The same store on its own host: it was never published, so there is nothing there.
    expect((await page.goto(storeUrl(DRAFT_STORE.slug)))?.status()).toBe(404);
  });

  test("leads nowhere without a token, with a wrong one, or on a store's own host", async ({ request }) => {
    const wrong = `${DRAFT_STORE.previewToken.slice(0, 42)}B`;
    for (const path of ["/", `/${wrong}`, `/${DRAFT_STORE.slug}`, `/preview/${DRAFT_STORE.previewToken}`]) {
      expect((await request.get(`${SERVER_URL}${path}`, { headers: { host: PREVIEW_HOST } })).status(), path).toBe(404);
    }
    // A published store's host does not serve previews, its own or another's.
    for (const path of [`/preview/${DRAFT_STORE.previewToken}`, `/${DRAFT_STORE.previewToken}`]) {
      expect((await request.get(`${SERVER_URL}${path}`, { headers: { host: storeHost(STORE_1.slug) } })).status(), path).toBe(404);
    }
  });

  test("is for looking only: a request that would change something is refused, whatever it carries", async ({ request }) => {
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const response = await request[method](`${SERVER_URL}/${DRAFT_STORE.previewToken}/api/store`, { headers: { host: PREVIEW_HOST, origin: `http://${PREVIEW_HOST}` }, data: {} });
      expect(response.status(), method).toBe(403);
    }
    // A header naming another store changes nothing: the store comes from the token alone.
    const page = await request.get(`${SERVER_URL}/${DRAFT_STORE.previewToken}`, { headers: { host: PREVIEW_HOST, "x-orvistra-store-id": STORE_1.id } });
    expect(await page.text()).toContain(`data-store="${DRAFT_STORE.slug}"`);
    expect(await page.text()).not.toContain(`data-store="${STORE_1.slug}"`);
  });

  test("stops at once when the link is reset", async ({ page }) => {
    const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
    const fresh = "e2e-preview-token-not-real-000000000000000C";
    runSql(stores, `UPDATE stores SET preview_token = '${fresh}' WHERE id = '${DRAFT_STORE.id}';`);
    try {
      expect((await page.goto(previewUrl(DRAFT_STORE.previewToken)))?.status()).toBe(404);
      expect((await page.goto(previewUrl(fresh)))?.status()).toBe(200);
      await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", DRAFT_STORE.slug);
    } finally {
      runSql(stores, `UPDATE stores SET preview_token = '${DRAFT_STORE.previewToken}' WHERE id = '${DRAFT_STORE.id}';`);
    }
  });
});
