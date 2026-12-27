/**
 * The demo's answers (docs/features/sites/demo.md): a template's own sample store, read the way a
 * store's pages read the API, so a demo page is drawn by the same code. Pure: no request, no
 * clock. A list narrows, sorts and pages the sample products the way a store's does.
 */
import { defaultSettings, demoSettings, type TemplateDefinition, type TemplateKey, templates } from "@orvistra/templates";
import type { CartData } from "../cart-rules";
import type { CatalogData, ListQuery, ProductData, ProductsData } from "../catalog-view";
import type { SiteData } from "../site";
import { DEMO_MINOR_UNITS, demoCard, demoModels, demoPictureFacts, demoCartOf, demoCatalogOf, demoIndexOf, demoLowest, demoProduct, demoSpecPair, demoVideoFacts } from "./demo-store";

/**
 * Products on one page of a sample list. Fewer than a store's (24, `STORE_LIST_PAGE` in the API) on
 * purpose: a sample has a few products, and its list should still show its pages and the way between them.
 */
export const DEMO_PAGE_SIZE = 6;

/** The sample store's site in its template: the template's defaults with the sample's words, checked by its schema. */
export function demoSiteData(template: TemplateKey): SiteData {
  const definition = templates[template] as TemplateDefinition<unknown>;
  const settings = demoSettings(definition) ?? defaultSettings(definition);
  return { template, version: definition.version, settings, facts: definition.demo.facts, pictures: demoPictureFacts(definition.demo), models: demoModels(definition.demo), videos: demoVideoFacts(definition.demo) };
}

export const demoCatalog = (template: TemplateKey): CatalogData => demoCatalogOf(templates[template].demo);
export const demoCart = (template: TemplateKey): CartData => demoCartOf(templates[template].demo);

/** A list of the sample products as the API would answer `query` in `category`. Prices in the query are as the store writes them. */
export function demoProducts(template: TemplateKey, query: ListQuery, category: string | null): ProductsData {
  const { demo } = templates[template];
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const minor = (value: string): number | null => (value === "" ? null : Math.round(Number(value) * 10 ** DEMO_MINOR_UNITS));
  const [min, max] = [minor(query.priceMin), minor(query.priceMax)];
  const found = demo.products
    .map((product, index) => ({ product, index, lowest: demoLowest(product, index) }))
    .filter(({ product, index, lowest }) => {
      const text = `${product.title.en} ${product.title.ar} ${product.description.en} ${product.description.ar}`.toLowerCase();
      // Every filter asked is met by one of its choices the product has, as a store's list narrows.
      const specs = demo.filters.every((filter, at) => {
        const asked = filter.choices.map((_, choice) => demoSpecPair(at, choice)).filter((pair) => query.spec.includes(pair));
        return asked.length === 0 || product.specs.some((choice) => asked.includes(demoSpecPair(at, choice)));
      });
      return (category === null || product.category === category) && words.every((word) => text.includes(word)) && (min === null || lowest >= min) && (max === null || lowest <= max) && specs && index >= 0;
    });
  const sorted =
    query.sort === "newest" ? [...found].sort((a, b) => a.product.age - b.product.age) : query.sort === "price_asc" ? [...found].sort((a, b) => a.lowest - b.lowest) : query.sort === "price_desc" ? [...found].sort((a, b) => b.lowest - a.lowest) : found;
  const pages = Math.max(1, Math.ceil(sorted.length / DEMO_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  return { items: sorted.slice((page - 1) * DEMO_PAGE_SIZE, page * DEMO_PAGE_SIZE).map(({ index }) => demoCard(demo, index)), total: sorted.length, page, pages, pictureFacts: demoPictureFacts(demo) };
}

/** One sample product by the key in its address, or null. */
export function demoProductByKey(template: TemplateKey, key: string): ProductData | null {
  const { demo } = templates[template];
  const index = demoIndexOf(key);
  return index >= 0 && index < demo.products.length ? demoProduct(demo, index) : null;
}
