import { catalogPath, customPagePath, type CatalogRoute, type Language, languagePrefix, PAGE_KEYS, readSiteContent, type SiteContent } from "@orvistra/templates";
import { logoPictures } from "./picture-addresses";
import { SITEMAP_PATH } from "./store-routes";
import { pageAddress, type Site, usesOf } from "./site";

/**
 * What a store's host tells a search engine beside its pages (docs/features/sites/seo.md): the
 * sitemap, robots.txt and the home page's structured data. The platform builds all of it from the
 * store's data; no template has a say. Pure: the routes read the store and answer with these.
 */

/** Paths that are one shopper's own, or a search's results: never listed. Some come with later stages; they are closed from the start. */
const PRIVATE_PATHS = ["search", "cart", "checkout", "account", "orders"];

/** A store's public address: its own domain while it is there, else its host on the stores domain. Its pages are served over https wherever a search engine reaches them. */
export const storeOrigin = (store: { slug: string; host: string | null }, storesDomain: string): string => `https://${store.host ?? `${store.slug}.${storesDomain}`}`;

const xml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Every page of the store once per language, each naming the same page in the store's other
 * languages (and where a visitor with neither is sent), with the day the store last changed.
 */
export interface CatalogAddresses {
  products: Array<{ key: string; slug: string; updatedAt: string }>;
  categories: Array<{ slug: string; updatedAt: string }>;
}

export function sitemapXml(site: Site, origin: string, catalog: CatalogAddresses = { products: [], categories: [] }): string {
  const { languages, defaultLanguage } = site.facts;
  const at = (page: (typeof PAGE_KEYS)[number], language: Language): string => xml(`${origin}${pageAddress("", page, site, language)}`);
  const changed = (when: string | null): string => (when && !Number.isNaN(Date.parse(when)) ? `<lastmod>${new Date(when).toISOString()}</lastmod>` : "");
  const entries = (address: (language: Language) => string, when: string | null): string[] =>
    languages.map((language) => {
      const others =
        languages.length > 1
          ? [...languages.map((other) => `<xhtml:link rel="alternate" hreflang="${other}" href="${address(other)}"/>`), `<xhtml:link rel="alternate" hreflang="x-default" href="${address(defaultLanguage)}"/>`].join("")
          : "";
      return `<url><loc>${address(language)}</loc>${changed(when)}${others}</url>`;
    });
  const inCatalog = (route: CatalogRoute) => (language: Language): string => xml(`${origin}${languagePrefix(language, defaultLanguage)}${catalogPath(route)}`);
  // The catalog's pages only once the store shows a product: an empty list is not worth a visit. Only the pages its template has.
  const uses = usesOf(site);
  const urls = [
    ...PAGE_KEYS.flatMap((page) => entries((language) => at(page, language), site.updatedAt)),
    ...(catalog.products.length > 0 && uses.products === "list" ? entries(inCatalog({ page: "products" }), site.updatedAt) : []),
    ...(uses.categories ? catalog.categories : []).flatMap((category) => entries(inCatalog({ page: "category", slug: category.slug }), category.updatedAt)),
    ...site.pages.filter((page) => page.listed && uses.customPages).flatMap((page) => entries((language) => xml(`${origin}${languagePrefix(language, defaultLanguage)}${customPagePath(page.slug)}`), page.updatedAt)),
    ...catalog.products.flatMap((product) => entries(inCatalog({ page: "product", slug: product.slug, key: product.key }), product.updatedAt)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * What a crawler may read. Where stores are listed: every page, but not the calls a page makes,
 * the report form, a search's results, nor what is one shopper's own (the cart, the checkout, the
 * account, an order), in either language; and where the sitemap is. Elsewhere (a staging server): nothing.
 */
export function robotsTxt(origin: string, indexable: boolean): string {
  if (!indexable) return "User-agent: *\nDisallow: /\n";
  const closed = ["report", ...PRIVATE_PATHS].flatMap((name) => [`Disallow: /${name}`, `Disallow: /*/${name}`]).join("\n");
  return `User-agent: *\nAllow: /\nDisallow: /api/\n${closed}\n\nSitemap: ${origin}${SITEMAP_PATH}\n`;
}

/**
 * The home page's structured data: who the store is and that this is its site. From the store's
 * data only (plan 10 shared rules, section 8): its name, its address, its logo when it has one,
 * what it sells, the social pages it lists, and how it is reached as it lets the public know
 * (docs/features/business-details.md): its phone, its email and, only while it shows it, its
 * address in the page's language. No rating, review or price.
 */
export function structuredData(site: Site, origin: string): object[] {
  const { facts } = site;
  const home = `${origin}${pageAddress("", "home", site)}`;
  const logo = facts.logo.main && Object.hasOwn(site.pictures, facts.logo.main) ? `${origin}${logoPictures("", facts.logo.main, site.pictures[facts.logo.main]!).mark}` : null;
  const content: SiteContent = readSiteContent((site.settings as { site?: unknown } | null)?.site);
  const sameAs = content.social.map((link) => link.url);
  const contact = facts.contact ?? null;
  const place = contact?.address ?? null;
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
      ...(contact?.phone ? { telephone: contact.phone } : {}),
      ...(contact?.email ? { email: contact.email } : {}),
      ...(place ? { address: { "@type": "PostalAddress", streetAddress: place.street, addressLocality: place.area.name[site.language], addressRegion: place.governorate.name[site.language], addressCountry: facts.country } } : {}),
    },
    { "@context": "https://schema.org", "@type": "WebSite", "@id": `${origin}/#website`, name: facts.name, url: home, inLanguage: site.language, publisher: { "@id": `${origin}/#organization` } },
  ];
}

/** One product for a search engine: what it is and what it sells at, from the catalog only. Never a rating or a review. Addresses are paths on the store's public host. */
export interface ProductFacts {
  address: string;
  title: string;
  description: string;
  images: string[];
  store: string;
  currency: string | null;
  minorUnits: number;
  variants: Array<{ price: number; available: boolean }>;
  trail: Array<{ label: string; href: string }>;
}

const whole = (origin: string, path: string): string => (/^https?:\/\//.test(path) ? path : `${origin}${path}`);

/** The way to a page, as a search engine shows it above a result. */
export function breadcrumbData(origin: string, steps: Array<{ label: string; href: string }>): object {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: steps.map((step, index) => ({ "@type": "ListItem", position: index + 1, name: step.label, item: whole(origin, step.href) })) };
}

export function productData(product: ProductFacts, origin: string): object[] {
  const url = whole(origin, product.address);
  const amount = (minor: number): string => (minor / 10 ** product.minorUnits).toFixed(product.minorUnits);
  const prices = product.variants.map((variant) => variant.price);
  const availability = product.variants.some((variant) => variant.available) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const offers =
    !product.currency || prices.length === 0
      ? null
      : prices.length === 1
        ? { "@type": "Offer", url, price: amount(prices[0]!), priceCurrency: product.currency, availability }
        : { "@type": "AggregateOffer", url, lowPrice: amount(Math.min(...prices)), highPrice: amount(Math.max(...prices)), offerCount: prices.length, priceCurrency: product.currency, availability };
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": `${url}#product`,
      name: product.title,
      url,
      ...(product.description ? { description: product.description } : {}),
      ...(product.images.length > 0 ? { image: product.images.map((image) => whole(origin, image)) } : {}),
      brand: { "@type": "Brand", name: product.store },
      ...(offers ? { offers } : {}),
    },
    breadcrumbData(origin, [...product.trail, { label: product.title, href: product.address }]),
  ];
}

/** Structured data as it is written inside a `<script>`: nothing in a merchant's text can end the element. */
export const jsonLd = (data: object): string => JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
