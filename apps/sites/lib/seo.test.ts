import type { StoreFacts } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { jsonLd, productData, robotsTxt, sitemapXml, storeOrigin, structuredData } from "./seo";
import { inLanguage, siteOf } from "./site";

const LOGO = "00000000-0000-4000-8000-0000000000f3";
const ORIGIN = "https://test-store-1.stores.test";
const facts: StoreFacts = {
  name: "Test Business 1",
  offer: "Hand-made test goods.",
  logo: { main: null, dark: null },
  colors: { main: null, accent: null, background: null, text: null },
  fonts: { heading: null, body: null },
  channels: [],
  country: "EG",
  languages: ["en"],
  defaultLanguage: "en",
};
const site = (over: Partial<StoreFacts> = {}, settings: unknown = {}, pictures = {}) => siteOf({ template: "essential", version: 1, settings, facts: { ...facts, ...over }, pictures, updatedAt: "2027-01-19T10:00:00.000Z" });
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

describe("what a store's host tells a search engine (docs/features/sites/seo.md)", () => {
  it("has its public address from its slug and the stores domain", () => {
    expect(storeOrigin({ slug: "test-store-1", host: null }, "stores.test")).toBe(ORIGIN);
    expect(storeOrigin({ slug: "test-store-1", host: "www.example.com" }, "stores.test")).toBe("https://www.example.com");
  });

  it("lists every page once, with the day the store last changed, and no other language to name", () => {
    const xml = sitemapXml(site(), ORIGIN);
    expect(locs(xml)).toEqual(["/", "/about", "/contact", "/policies/returns", "/policies/shipping", "/policies/privacy", "/policies/terms"].map((path) => `${ORIGIN}${path}`));
    expect(xml.match(/<lastmod>2027-01-19T10:00:00.000Z<\/lastmod>/g)).toHaveLength(7);
    expect(xml).not.toContain("hreflang");
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it("lists the custom pages the merchant lets search engines list, and no other", () => {
    const page = { title: { en: "Winter", ar: "" }, inMenu: false, updatedAt: "2027-01-20T10:00:00.000Z" };
    const xml = sitemapXml({ ...site(), pages: [{ ...page, slug: "winter", listed: true }, { ...page, slug: "partners", listed: false }] }, ORIGIN);
    expect(locs(xml)).toContain(`${ORIGIN}/pages/winter`);
    expect(xml).not.toContain("partners");
  });

  it("lists every page once per language, each naming the page in both and where everyone else is sent", () => {
    const xml = sitemapXml(site({ languages: ["ar", "en"], defaultLanguage: "ar" }), ORIGIN);
    const all = locs(xml);
    expect(all).toHaveLength(14);
    expect(new Set(all).size).toBe(14);
    expect(all).toEqual(expect.arrayContaining([`${ORIGIN}/`, `${ORIGIN}/en`, `${ORIGIN}/about`, `${ORIGIN}/en/about`, `${ORIGIN}/en/policies/terms`]));
    const about = xml.split("\n").find((line) => line.includes(`<loc>${ORIGIN}/en/about</loc>`))!;
    expect(about).toContain(`<xhtml:link rel="alternate" hreflang="ar" href="${ORIGIN}/about"/>`);
    expect(about).toContain(`<xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/en/about"/>`);
    expect(about).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/about"/>`);
  });

  it("leaves the date out when the store's is not known", () => {
    const undated = siteOf({ template: "essential", version: 1, settings: {}, facts, pictures: {} });
    expect(sitemapXml(undated, ORIGIN)).not.toContain("lastmod");
  });

  it("lets crawlers read a store's pages and not its calls or its report form; nothing where stores are not listed", () => {
    const open = robotsTxt(ORIGIN, true);
    expect(open).toContain("User-agent: *\nAllow: /\n");
    expect(open).toContain("Disallow: /api/\n");
    expect(open).toContain("Disallow: /report\n");
    expect(open).toContain(`Sitemap: ${ORIGIN}/sitemap.xml\n`);
    expect(robotsTxt(ORIGIN, false)).toBe("User-agent: *\nDisallow: /\n");
  });

  it("says who the store is on its home page, from the store's data only", () => {
    const settings = { site: { social: [{ network: "instagram", url: "https://www.instagram.com/testbusiness1" }] } };
    const [organization, website] = structuredData(inLanguage(site({ languages: ["ar", "en"], defaultLanguage: "ar", logo: { main: LOGO, dark: null } }, settings, { [LOGO]: { width: 240, height: 80 } }), "en"), ORIGIN);
    expect(organization).toEqual({
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${ORIGIN}/#organization`,
      name: "Test Business 1",
      url: `${ORIGIN}/`,
      logo: `${ORIGIN}/media/${LOGO}`,
      description: "Hand-made test goods.",
      sameAs: ["https://www.instagram.com/testbusiness1"],
    });
    expect(website).toEqual({ "@context": "https://schema.org", "@type": "WebSite", "@id": `${ORIGIN}/#website`, name: "Test Business 1", url: `${ORIGIN}/en`, inLanguage: "en", publisher: { "@id": `${ORIGIN}/#organization` } });
    // How it is reached, as it lets the public know (business-details.md): the address only when it was handed, in the page's language.
    const contact = { phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", address: null, hours: null };
    const [reached] = structuredData(site({ contact }), ORIGIN);
    // The kept form, as a machine reads it: never the groups a person sees. A landline too.
    expect(reached).toMatchObject({ telephone: "+201001234567", email: "hello@test-shop-1.example" });
    expect(reached).not.toHaveProperty("address");
    const address = { governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "3", name: { en: "Maadi", ar: "المعادي" } }, street: "12 Test Street", landmark: null, mapsLink: null };
    const [placed] = structuredData(inLanguage(site({ contact: { ...contact, address }, languages: ["en", "ar"] }), "ar"), ORIGIN);
    expect((placed as { address: object }).address).toEqual({ "@type": "PostalAddress", streetAddress: "12 Test Street", addressLocality: "المعادي", addressRegion: "القاهرة", addressCountry: "EG" });
    // Nothing the store does not have: no logo, no description, no social pages, and never a rating or a price.
    const [bare] = structuredData(site({ offer: null }), ORIGIN);
    expect(Object.keys(bare!).sort()).toEqual(["@context", "@id", "@type", "name", "url"]);
  });

  it("writes structured data so no text in it can end its element", () => {
    const written = jsonLd({ name: "</script><script>alert(1)</script> & co" });
    expect(written).not.toContain("<");
    expect(written).not.toContain(">");
    expect(JSON.parse(written)).toEqual({ name: "</script><script>alert(1)</script> & co" });
  });

  it("lists the catalog too: its products page, each category and each product, in every language, with the day each last changed", () => {
    const catalog = { products: [{ key: "0a1b2c3d", slug: "test-bag", updatedAt: "2027-01-20T08:00:00.000Z" }], categories: [{ slug: "bags", updatedAt: "2027-01-18T08:00:00.000Z" }] };
    const xml = sitemapXml(site({ languages: ["ar", "en"], defaultLanguage: "ar" }), ORIGIN, catalog);
    for (const path of ["/products", "/en/products", "/categories/bags", "/en/categories/bags", "/products/test-bag-0a1b2c3d", "/en/products/test-bag-0a1b2c3d"]) expect(locs(xml), path).toContain(ORIGIN + path);
    expect(xml).toContain("<loc>" + ORIGIN + "/products/test-bag-0a1b2c3d</loc><lastmod>2027-01-20T08:00:00.000Z</lastmod>");
    expect(xml).toContain(`hreflang="en" href="${ORIGIN}/en/products/test-bag-0a1b2c3d"`);
    // A store that shows no product has no products page worth a visit.
    expect(locs(sitemapXml(site(), ORIGIN))).not.toContain(ORIGIN + "/products");
  });

  it("closes a search's results and what is one shopper's own to crawlers, in either language", () => {
    const open = robotsTxt(ORIGIN, true);
    for (const name of ["search", "cart", "checkout", "account", "orders", "report"]) {
      expect(open, name).toContain("Disallow: /" + name + "\n");
      expect(open, name).toContain("Disallow: /*/" + name + "\n");
    }
  });

  it("describes a product by what the catalog says: one price, or the range of its variants, and the way to it", () => {
    const facts = { address: "/products/test-bag-0a1b2c3d", title: "Test bag", description: "A bag for tests.", images: ["/media/x/v1/640.webp"], store: "Test Business 1", currency: "USD", minorUnits: 2, variants: [{ price: 4950, available: false }], trail: [{ label: "Products", href: "/products" }] };
    const [one, trail] = productData(facts, ORIGIN) as [Record<string, unknown>, { itemListElement: unknown[] }];
    expect(one).toMatchObject({ "@type": "Product", name: "Test bag", url: ORIGIN + "/products/test-bag-0a1b2c3d", image: [ORIGIN + "/media/x/v1/640.webp"], offers: { "@type": "Offer", price: "49.50", priceCurrency: "USD", availability: "https://schema.org/OutOfStock" } });
    expect(JSON.stringify(one)).not.toMatch(/rating|review/i);
    expect(trail.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Products", item: ORIGIN + "/products" },
      { "@type": "ListItem", position: 2, name: "Test bag", item: ORIGIN + "/products/test-bag-0a1b2c3d" },
    ]);
    const [many] = productData({ ...facts, variants: [{ price: 4950, available: false }, { price: 6000, available: true }] }, ORIGIN) as [Record<string, unknown>];
    expect(many.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "49.50", highPrice: "60.00", offerCount: 2, availability: "https://schema.org/InStock" });
    // No currency, no price said.
    expect(productData({ ...facts, currency: null }, ORIGIN)[0]).not.toHaveProperty("offers");
  });
});
