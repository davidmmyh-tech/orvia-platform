import type { PageKey } from "./pages.ts";
import type { RichText } from "./rich-text.ts";
import type { ShownPicture } from "./view-types.ts";

/**
 * A store's catalog pages (plan 10, stage 13): their addresses, which the platform owns like
 * every page's, and what a template is handed to draw them. Everything here is ready to show:
 * texts are already in the page's language, prices already written, links already addresses.
 * A template draws it and decides nothing.
 */
export const CATALOG_PAGES = ["products", "category", "product", "search"] as const;
export type CatalogPage = (typeof CATALOG_PAGES)[number];
/** Every kind of page a store shows through its template: its own, the catalog's, a custom one (sites/custom-pages.md), and "not found". */
/**
 * The platform's own pages (the cart, the checkout, a shopper's account, an order): drawn whole
 * by the platform, and placed by the template between its header and footer
 * (`ViewProps.platform`), so they have the store's top bar. The report form is not one: it stays
 * the platform's alone (docs/features/sites/abuse-controls.md).
 */
export const PLATFORM_PAGES = ["cart", "checkout", "account", "order"] as const;
export type PlatformPage = (typeof PLATFORM_PAGES)[number];
export type ShownPage = PageKey | CatalogPage | PlatformPage | "custom" | "notFound";
export const isCatalogPage = (value: unknown): value is CatalogPage => (CATALOG_PAGES as readonly unknown[]).includes(value);
export const isPlatformPage = (value: unknown): value is PlatformPage => (PLATFORM_PAGES as readonly unknown[]).includes(value);

export type CatalogRoute = { page: "products" } | { page: "search" } | { page: "category"; slug: string } | { page: "product"; slug: string; key: string };

export const PRODUCTS_PATH = "/products";
export const SEARCH_PATH = "/search";
const CATEGORY_PREFIX = "/categories/";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A product's own part of its address: its slug, then the 8 letters that find it whatever the slug says. */
const PRODUCT = /^(?:([a-z0-9]+(?:-[a-z0-9]+)*)-)?([0-9a-f]{8})$/;

/** The catalog page at a path inside a store, or null. */
export function catalogRouteOf(pathname: string): CatalogRoute | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === PRODUCTS_PATH) return { page: "products" };
  if (path === SEARCH_PATH) return { page: "search" };
  if (path.startsWith(CATEGORY_PREFIX)) {
    const slug = path.slice(CATEGORY_PREFIX.length);
    return SLUG.test(slug) ? { page: "category", slug } : null;
  }
  if (path.startsWith(`${PRODUCTS_PATH}/`)) {
    const match = PRODUCT.exec(path.slice(PRODUCTS_PATH.length + 1));
    return match ? { page: "product", slug: match[1] ?? "", key: match[2]! } : null;
  }
  return null;
}

export function catalogPath(route: CatalogRoute): string {
  if (route.page === "products") return PRODUCTS_PATH;
  if (route.page === "search") return SEARCH_PATH;
  if (route.page === "category") return `${CATEGORY_PREFIX}${route.slug}`;
  return `${PRODUCTS_PATH}/${route.slug ? `${route.slug}-` : ""}${route.key}`;
}

/** What a list's address may carry, beside its path. Anything else is not the list's and is dropped. */
export const LIST_SORTS = ["newest", "price_asc", "price_desc"] as const;
export type ListSort = (typeof LIST_SORTS)[number];
export const LIST_PARAMS = ["q", "sort", "page", "priceMin", "priceMax", "sale", "spec"] as const;
/** The parameter that says which variant of a product is shown. Never an address of its own: the page's one address is the product's. */
export const VARIANT_PARAM = "variant";

/**
 * An amount as a page writes it: whole minor units into the currency's own form, in the page's
 * language and the store's country (`ar-EG` writes Arabic digits). The one place a price becomes text.
 */
export function formatMoney(amount: number, currency: string, minorUnits: number, language: string, country: string): string {
  const locale = /^[A-Za-z]{2}$/.test(country) ? `${language}-${country.toUpperCase()}` : language;
  const value = amount / 10 ** minorUnits;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: Number.isInteger(value) ? 0 : minorUnits, maximumFractionDigits: minorUnits }).format(value);
  } catch {
    return `${value.toFixed(minorUnits)} ${currency}`;
  }
}

export interface ProductCardView {
  href: string;
  title: string;
  picture: ShownPicture | null;
  /** What the picture shows; empty when nobody wrote it. */
  alt: string;
  /** Written out, or null when no price can be shown. */
  price: string | null;
  /** The price crossed out beside it. */
  compareAt: string | null;
  /** How much of the crossed-out price is off, written out ("25% off"); null when nothing is crossed out. */
  saving: string | null;
  /** Its variants sell at different prices: the price is the lowest. */
  from: boolean;
  available: boolean;
  /**
   * Adds the product to the cart from its card (the kit's `QuickAdd`): a form posted to `action`
   * with `variantId`, `next` and `quantity`; or, where the shopper has something to choose first
   * (`variantId` null), its choices asked at `choices` (`ProductPickView`). Null where it is out
   * of stock or nothing is bought from this page.
   */
  quickBuy: { action: string; next: string; variantId: string | null; choices: string } | null;
}

/** One row of a home page's products: a category, or what is on sale. */
export interface ShelfView {
  label: string;
  /** The whole list. */
  href: string;
  items: ProductCardView[];
}

export interface CatalogLinkView {
  label: string;
  href: string;
  current: boolean;
}

export interface CatalogListView {
  kind: "products" | "category" | "search";
  /** The category's name; null for the whole store and for a search. */
  title: string | null;
  /** What was searched, as it was typed. Empty outside a search. */
  query: string;
  /** A search that could not run: under two letters, or too many in a minute. */
  notice: "short" | "limited" | null;
  /** "24 products", "3 results for …": counted and written by the platform. */
  summary: string;
  items: ProductCardView[];
  /** Every category that has something to show, and the whole store first. */
  categories: CatalogLinkView[];
  sorts: CatalogLinkView[];
  filters: Array<{ name: string; choices: CatalogLinkView[] }>;
  /** A form that narrows the list by price, typed as the store writes its prices. `hidden`: what the list already carries, sent along. Null where no price is shown. */
  price: { action: string; min: string; max: string; hidden: Array<{ name: string; value: string }> } | null;
  /** The same list with nothing narrowing it; null when nothing does. */
  clear: string | null;
  pages: { summary: string; previous: string | null; next: string | null } | null;
  /** Where the search form sends its words (`q`); null where the template has no search (`uses.search`). */
  searchAction: string | null;
}

export interface ProductOptionView {
  name: string;
  /** `href`: the same page with this value chosen, `variantId` the variant it then shows; null when no variant has it with the other choices. */
  values: Array<{ label: string; href: string | null; variantId: string | null; chosen: boolean; available: boolean }>;
}

/** A question the product asks when it is added to the cart: an input named `name`, up to `maxLength`. */
export interface BuyerQuestionView {
  name: string;
  label: string;
  required: boolean;
  maxLength: number;
}

export interface ProductBuyView {
  action: string;
  /** Where the shopper is sent after adding: the cart, in the page's language. */
  next: string;
  variantId: string;
  /** The most one line takes. */
  maxQuantity: number;
  questions: BuyerQuestionView[];
}

export interface ProductView {
  title: string;
  description: string;
  /** The way back: the store's products, then the product's first category. */
  trail: Array<{ label: string; href: string }>;
  /** In order; the chosen variant's own picture first when it has one. */
  pictures: Array<{ picture: ShownPicture; alt: string }>;
  options: ProductOptionView[];
  /** The chosen variant's. */
  price: string | null;
  compareAt: string | null;
  saving: string | null;
  available: boolean;
  /** The chosen variant. */
  variantId: string | null;
  /**
   * The form that adds the chosen variant to the cart, posted as it is (the page has no script):
   * `variantId` and `quantity`, and each question's answer under its `name`. Null where nothing is
   * bought from this page: the variant cannot be, or the store takes no orders here (a preview).
   */
  buy: ProductBuyView | null;
  specs: Array<{ name: string; value: string }>;
  sections: Array<{ title: string; content: RichText }>;
  others: ProductCardView[];
  share: { whatsapp: string; url: string };
}

/** What a card's dialog is answered (`AddInPlace`): what is chosen before a product is added, for the variant asked. */
export type ProductPickView = Pick<ProductView, "title" | "options" | "price" | "compareAt" | "saving" | "available" | "buy"> & { href: string; picture: ShownPicture | null; alt: string };

/** What a catalog page, the header and the home page are handed. Null in a store's page that reads no catalog. */
export interface CatalogView {
  /** The store shows at least one product: its menu leads to them. */
  open: boolean;
  productsHref: string;
  /** The shopper's cart, where the store takes orders; null elsewhere (a preview, a store not taking orders). */
  cartHref: string | null;
  /**
   * How many items the shopper's cart holds, for a mark on its link: `known` where every visitor's
   * page shows the same cart (the demo's sample), else `from`, where the browser asks for it (one
   * shopper's, so never drawn into a kept page). Absent or null with no cart. Drawn by the kit's
   * `CartCount`.
   */
  cartCount?: { known: number } | { from: string } | null;
  /** The shopper's account in this store, on the same pages as the cart; null elsewhere. */
  accountHref: string | null;
  /** The store's search, a page of its own; null where the template has none (`uses.search`). */
  searchHref: string | null;
  /** For the home page: the first of the store's list. */
  featured: ProductCardView[];
  /** For the home page: the whole store, then every category that has something to show. */
  categories: CatalogLinkView[];
  /** For the home page of a template with shelves (`uses.shelves`): the first categories, each with the first of its products. Absent elsewhere. */
  shelves?: ShelfView[];
  /** Beside them: the first products on sale; null when none is. */
  offers?: ShelfView | null;
  list: CatalogListView | null;
  product: ProductView | null;
}
