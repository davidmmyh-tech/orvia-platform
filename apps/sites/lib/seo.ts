import { type Language, PAGE_KEYS, readSiteContent, type SiteContent } from "@orvistra/templates";
import { logoPictures } from "./picture-addresses";
import { SITEMAP_PATH } from "./store-routes";
import { pageAddress, type Site } from "./site";

/**
 * What a store's host tells a search engine beside its pages (docs/features/sites/seo.md): the
 * sitemap, robots.txt and the home page's structured data. The platform builds all of it from the
 * store's data; no template has a say. Pure: the routes read the store and answer with these.
 */

/** A store's public address. Its pages are served over https wherever a search engine reaches them. */
export const storeOrigin = (slug: string, storesDomain: string): string => `https://${slug}.${storesDomain}`;

const xml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Every page of the store once per language, each naming the same page in the store's other
 * languages (and where a visitor with neither is sent), with the day the store last changed.
 */
export function sitemapXml(site: Site, origin: string): string {
  const { languages, defaultLanguage } = site.facts;
  const at = (page: (typeof PAGE_KEYS)[number], language: Language): string => xml(`${origin}${pageAddress("", page, site, language)}`);
  const lastmod = site.updatedAt && !Number.isNaN(Date.parse(site.updatedAt)) ? `<lastmod>${new Date(site.updatedAt).toISOString()}</lastmod>` : "";
  const urls = PAGE_KEYS.flatMap((page) =>
    languages.map((language) => {
      const others =
        languages.length > 1
          ? [...languages.map((other) => `<xhtml:link rel="alternate" hreflang="${other}" href="${at(page, other)}"/>`), `<xhtml:link rel="alternate" hreflang="x-default" href="${at(page, defaultLanguage)}"/>`].join("")
          : "";
      return `<url><loc>${at(page, language)}</loc>${lastmod}${others}</url>`;
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * What a crawler may read. Where stores are listed: every page, but not the calls a page makes
 * nor the report form, and where the sitemap is. Elsewhere (a staging server): nothing.
 */
export function robotsTxt(origin: string, indexable: boolean): string {
  if (!indexable) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /report\nDisallow: /*/report\n\nSitemap: ${origin}${SITEMAP_PATH}\n`;
}

/**
 * The home page's structured data: who the store is and that this is its site. From the store's
 * data only (plan 10 shared rules, section 8): its name, its address, its logo when it has one,
 * what it sells, and the social pages it lists. No rating, review or price.
 */
export function structuredData(site: Site, origin: string): object[] {
  const { facts } = site;
  const home = `${origin}${pageAddress("", "home", site)}`;
  const logo = facts.logo.main && Object.hasOwn(site.pictures, facts.logo.main) ? `${origin}${logoPictures("", facts.logo.main, site.pictures[facts.logo.main]!).mark}` : null;
  const content: SiteContent = readSiteContent((site.settings as { site?: unknown } | null)?.site);
  const sameAs = content.social.map((link) => link.url);
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: facts.name,
      url: `${origin}/`,
      ...(logo ? { logo } : {}),
      ...(facts.offer ? { description: facts.offer } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
    },
    { "@context": "https://schema.org", "@type": "WebSite", "@id": `${origin}/#website`, name: facts.name, url: home, inLanguage: site.language, publisher: { "@id": `${origin}/#organization` } },
  ];
}

/** Structured data as it is written inside a `<script>`: nothing in a merchant's text can end the element. */
export const jsonLd = (data: object): string => JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
