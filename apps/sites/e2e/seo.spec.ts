import { expect, test } from "@playwright/test";
import { PREVIEW_HOST, SERVER_URL, STORE_1, STORE_1_PREVIEW_TOKEN, STORE_2, storeHost, storeUrl } from "./env";

/**
 * What a published store tells a search engine (docs/features/sites/seo.md): each page's tags,
 * the sitemap and robots.txt of its host, and who it is on its home page. The platform builds all
 * of it. Store 1 answers in English and Arabic, English first; store 2 in Arabic only. A store's
 * public address is https on its own host, whatever this run reaches it by.
 */
const ORIGIN_1 = `https://${STORE_1.slug}.localhost`;
const PAGES = ["/", "/about", "/contact", "/policies/returns", "/policies/shipping", "/policies/privacy", "/policies/terms"];

test.describe("a store's pages for a search engine", () => {
  test("every page has one main heading, a title, a description, its one address and the same page in each language", async ({ page }) => {
    const titles = new Set<string>();
    for (const path of PAGES) {
      for (const [language, prefix] of [["en", ""], ["ar", "/ar"]] as const) {
        const address = `${prefix}${path === "/" ? "" : path}` || "/";
        await page.goto(storeUrl(STORE_1.slug, address));
        await expect(page.locator("html"), address).toHaveAttribute("lang", language);
        await expect(page.locator("h1"), address).toHaveCount(1);
        const title = await page.title();
        expect(title.length, address).toBeGreaterThan(0);
        titles.add(`${language}:${title}`);
        expect(((await page.locator('meta[name="description"]').getAttribute("content")) ?? "").length, address).toBeGreaterThan(0);
        await expect(page.locator('link[rel="canonical"]'), address).toHaveAttribute("href", `${ORIGIN_1}${address === "/" ? "" : address}`);
        const other = path === "/" ? "" : path;
        await expect(page.locator('link[rel="alternate"][hreflang="en"]'), address).toHaveAttribute("href", new RegExp(`^${ORIGIN_1}${other || "/?"}$`));
        await expect(page.locator('link[rel="alternate"][hreflang="ar"]'), address).toHaveAttribute("href", `${ORIGIN_1}/ar${other}`);
        await expect(page.locator('link[rel="alternate"][hreflang="x-default"]'), address).toHaveAttribute("href", new RegExp(`^${ORIGIN_1}${other || "/?"}$`));
        await expect(page.locator('meta[name="robots"]'), address).toHaveAttribute("content", "index, follow");
        await expect(page.locator('meta[property="og:title"]'), address).toHaveAttribute("content", title);
        await expect(page.locator('meta[property="og:site_name"]'), address).toHaveAttribute("content", "Test Brand 1");
      }
    }
    // No two pages of one language share a title.
    expect(titles.size).toBe(PAGES.length * 2);
  });

  test("a store with one language names no other, and a page that is nowhere is not listed", async ({ page }) => {
    await page.goto(storeUrl(STORE_2.slug, "/about"));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://${STORE_2.slug}.localhost/about`);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);

    const missing = await page.goto(storeUrl(STORE_1.slug, "/products/chair"));
    expect(missing?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    // The platform's own form is not a page of the store to list.
    await page.goto(storeUrl(STORE_1.slug, "/report"));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  });

  test("the home page says who the store is, in data a search engine reads", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const data = blocks.map((block) => JSON.parse(block) as Record<string, unknown>);
    expect(data.map((item) => item["@type"])).toEqual(["Organization", "WebSite"]);
    expect(data[0]).toMatchObject({ name: "Test Brand 1", url: `${ORIGIN_1}/` });
    expect(data[1]).toMatchObject({ name: "Test Brand 1", url: `${ORIGIN_1}/`, inLanguage: "en" });
    // Nothing a store cannot back: no rating, review or price.
    expect(JSON.stringify(data)).not.toMatch(/rating|review|price/i);
    // Only the home page carries it.
    await page.goto(storeUrl(STORE_1.slug, "/about"));
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  });

  test("its host has a sitemap of every page once per language, and a robots.txt that names it", async ({ request }) => {
    const ask = (slug: string, path: string, host = storeHost(slug)) => request.get(`${SERVER_URL}${path}`, { headers: { host }, maxRedirects: 0 });
    const sitemap = await ask(STORE_1.slug, "/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toContain("application/xml");
    const xml = await sitemap.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    // The store's own pages; its catalog's and its custom ones are listed after them (e2e/catalog.spec.ts, e2e/custom-pages.spec.ts).
    expect(locs.filter((loc) => !/\/(products|categories|pages)(\/|$)/.test(loc ?? ""))).toHaveLength(PAGES.length * 2);
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toEqual(expect.arrayContaining([`${ORIGIN_1}/`, `${ORIGIN_1}/ar`, `${ORIGIN_1}/policies/terms`, `${ORIGIN_1}/ar/policies/terms`]));
    expect(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}T[^<]+<\/lastmod>/g)).toHaveLength(locs.length);
    expect(xml).toContain(`hreflang="x-default" href="${ORIGIN_1}/about"`);
    // One language: each page once.
    const single = await (await ask(STORE_2.slug, "/sitemap.xml")).text();
    expect([...single.matchAll(/<loc>/g)]).toHaveLength(PAGES.length);
    expect(single).not.toContain("hreflang");

    const robots = await ask(STORE_1.slug, "/robots.txt");
    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toContain("text/plain");
    const rules = await robots.text();
    expect(rules).toContain("User-agent: *\nAllow: /\n");
    expect(rules).toContain(`Sitemap: ${ORIGIN_1}/sitemap.xml`);

    // A host that is no store's has neither, and a preview is never listed and has no sitemap.
    expect((await ask("no-such-store", "/sitemap.xml")).status()).toBe(404);
    expect((await ask("no-such-store", "/robots.txt")).status()).toBe(404);
    expect((await ask(STORE_1.slug, `/${STORE_1_PREVIEW_TOKEN}/sitemap.xml`, PREVIEW_HOST)).status()).toBe(404);
    const preview = await ask(STORE_1.slug, `/${STORE_1_PREVIEW_TOKEN}`, PREVIEW_HOST);
    expect(preview.status()).toBe(200);
    expect(preview.headers()["x-robots-tag"]).toContain("noindex");
  });
});
