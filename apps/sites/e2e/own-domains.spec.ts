import { expect, test } from "@playwright/test";
import { DOMAIN_STORE, SERVER_URL, SITES_PORT, storeHost } from "./env";

const OWN_HOST = `${DOMAIN_STORE.hostname}:${String(SITES_PORT)}`;

// The browser is told where the domain is, as DNS would: this machine.
test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${DOMAIN_STORE.hostname} 127.0.0.1`] } });

/** A store at its merchant's own domain (docs/features/sites/own-domains.md). */
test.describe("a store at its own domain", () => {
  test("opens there, in both languages, and calls it its address", async ({ page, request }) => {
    expect((await page.goto(`http://${OWN_HOST}/`))?.status()).toBe(200);
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", DOMAIN_STORE.slug);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`^https://${DOMAIN_STORE.hostname}/?$`));
    expect((await page.goto(`http://${OWN_HOST}/ar/about`))?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const own = (path: string) => request.get(`${SERVER_URL}${path}`, { headers: { host: OWN_HOST } });
    expect(await (await own("/robots.txt")).text()).toContain(`https://${DOMAIN_STORE.hostname}/sitemap.xml`);
    const sitemap = await (await own("/sitemap.xml")).text();
    expect(sitemap).toContain(`https://${DOMAIN_STORE.hostname}/`);
    expect(sitemap).not.toContain(`${DOMAIN_STORE.slug}.`);
  });

  test("its address on the stores domain leads there for good, every path of it", async ({ request }) => {
    for (const path of ["/", "/about?size=m", "/robots.txt", "/sitemap.xml"]) {
      const moved = await request.get(`${SERVER_URL}${path}`, { headers: { host: storeHost(DOMAIN_STORE.slug) }, maxRedirects: 0 });
      expect(moved.status()).toBe(301);
      expect(moved.headers().location).toBe(`http://${OWN_HOST}${path}`);
    }
  });

  test("a domain no store has gets the platform's own page", async ({ request }) => {
    const res = await request.get(`${SERVER_URL}/`, { headers: { host: `www.test-brand-8.com:${String(SITES_PORT)}` } });
    expect(res.status()).toBe(404);
    expect(await res.text()).toContain("There's no store at this address");
  });
});
