/**
 * What of the platform's store a template uses, and how (docs/features/sites/templates.md, "What a
 * template uses"). Every store has the same features behind it; a template says which of them its
 * pages offer. The platform hands it only those: a page of a feature it leaves out answers "not
 * found", no link to one is made, and the Web designer is told what the store has
 * (`describeUses`), never what kind of business it should be.
 *
 * A new case (a template selling services or files) is a new value here, with what the
 * platform needs to serve it: its pages, its API under `/v1/storefront`, and the views that hand it
 * to a template. Until then a template cannot ask for it. `.claude/skills/templates` says how.
 */
import type { CatalogRoute } from "./catalog.ts";

export const PRODUCT_OFFERS = ["list", "one"] as const;
export type ProductOffer = (typeof PRODUCT_OFFERS)[number];

export interface TemplateUses {
  /**
   * How the store's products are offered. `list`: every published product, in a list with pages
   * and a sort, each with a page of its own, bought through the cart and checkout. `one`: the store
   * sells one product, its first published one: the home page presents it whole and can buy it,
   * its own page is there to choose a variant, and there is no list, category or search.
   */
  products: ProductOffer;
  /** The store's categories: a page per category and links to them. Off: one list of everything. */
  categories: boolean;
  /**
   * The home page is a shop floor: it is handed the first categories, each with the first of its
   * products, and the first products on sale. Needs `categories`. Off: it is handed the first of
   * the whole list alone.
   */
  shelves: boolean;
  /** A search page, and the search box on lists. */
  search: boolean;
  /** Narrowing a list by the products' specs, by price and to what is on sale. */
  filters: boolean;
  /** Shoppers' accounts: signing in by email, past orders. Off: guest checkout alone. */
  accounts: boolean;
  /** The merchant's custom pages (docs/features/sites/custom-pages.md), in the menu and at their addresses. */
  customPages: boolean;
}

/** What a template uses unless it says otherwise: every feature with pages of its own. Shelves are asked for by the template whose home page draws them. */
export const ALL_USES: TemplateUses = { products: "list", categories: true, shelves: false, search: true, filters: true, accounts: true, customPages: true };

/** The pages every store has, whatever its template uses. */
const ALWAYS = "the home page, an About page, a Contact page and four policy pages (returns, shipping, privacy, terms)";
const OFFERS: Record<ProductOffer, string> = {
  one: "one product, presented on the home page, which shows its price, its choices and the button that adds it to the cart, and a page of its own for choosing among its options; a cart and a checkout (cash on delivery, and online payment where the merchant connected one). It has no list of products",
  list: "a list of all the store's products with pages and a sort, a page for each product, a cart and a checkout (cash on delivery, and online payment where the merchant connected one)",
};
const PARTS: Array<[Exclude<keyof TemplateUses, "products" | "shelves">, string]> = [
  ["categories", "a page for each category of products, and links to them"],
  ["search", "a search page and a search box on the lists"],
  ["filters", "filters on the lists, by the products' specs, by price and by what is on sale"],
  ["accounts", "shoppers' accounts: signing in by email to see past orders"],
  ["customPages", "the merchant's own extra pages, which can be in the menu"],
];

/**
 * What the store has with this template, for a model, in English: facts only, so the words it
 * writes point at nothing the store does not have.
 */
export function describeUses(uses: TemplateUses): string {
  const has = PARTS.filter(([key]) => uses[key]).map(([, text]) => text);
  const lacks = PARTS.filter(([key]) => !uses[key]).map(([, text]) => text);
  const shelves = uses.shelves ? " The home page shows the first categories with some of the products of each, and the products on sale when there are any; it reads them from the store's catalog." : "";
  return [
    `The store has ${ALWAYS}; ${OFFERS[uses.products]}${has.length ? `; ${has.join("; ")}` : ""}.${shelves}`,
    lacks.length ? `Not in this store: ${lacks.join("; ")}. Never mention or link to these.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Whether a catalog page is one the template has: a category's page needs categories, the search page needs search. */
export function catalogRouteUsed(route: CatalogRoute, uses: TemplateUses): boolean {
  // One product: its own page is all the catalog has.
  if (uses.products === "one") return route.page === "product";
  if (route.page === "category") return uses.categories;
  if (route.page === "search") return uses.search;
  return true;
}

/** A list's address without what the template does not offer: no filter where it has no filters. */
export function usedQuery<Q extends { spec: readonly string[]; priceMin: string; priceMax: string; sale: boolean }>(query: Q, uses: TemplateUses): Q {
  return uses.filters ? query : { ...query, spec: [], priceMin: "", priceMax: "", sale: false };
}
