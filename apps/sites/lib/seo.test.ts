import type { StoreFacts } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { jsonLd, robotsTxt, sitemapXml, storeOrigin, structuredData } from "./seo";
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
    expect(storeOrigin("test-store-1", "stores.test")).toBe(ORIGIN);
  });

  it("lists every page once, with the day the store last changed, and no other language to name", () => {
    const xml = sitemapXml(site(), ORIGIN);
    expect(locs(xml)).toEqual(["/", "/about", "/contact", "/policies/returns", "/policies/shipping", "/policies/privacy", "/policies/terms"].map((path) => `${ORIGIN}${path}`));
    expect(xml.match(/<lastmod>2027-01-19T10:00:00.000Z<\/lastmod>/g)).toHaveLength(7);
    expect(xml).not.toContain("hreflang");
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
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
});
