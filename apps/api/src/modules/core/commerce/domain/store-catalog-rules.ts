/**
 * A store's catalog as its visitors read it (docs/features/commerce/storefront-catalog.md): the
 * key in a product's address, what a list may be asked for, and what a price and a stock number
 * become on a page. Pure: no database and no clock.
 */

/** Products on one page of a list. */
export const STORE_LIST_PAGE = 24;
/** A search needs this many letters; fewer finds nothing rather than everything. */
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 80;
/** Other products shown under a product: from its categories, newest first. */
export const OTHERS_SHOWN = 4;
/** The most choices a list is narrowed by at once. */
export const MAX_SPEC_FILTERS = 10;
/** A home page's shelves (`uses.shelves`): how many categories have one, how many products stand on each, and how many offers. */
export const HOME_SHELVES = 10;
export const SHELF_PRODUCTS = 12;
/** The most addresses of each kind a store's sitemap is given. */
export const SITEMAP_PRODUCTS = 5000;
/** One visitor's searches in one store, a minute. Its answer is never kept, so each one reaches the database. */
export const SEARCHES_PER_MINUTE = 30;

export const STORE_SORTS = ["newest", "price_asc", "price_desc"] as const;
export type StoreSort = (typeof STORE_SORTS)[number];

/**
 * A product's address is its slug and this key, the start of its id (plan 10, stage 13): the key
 * alone finds the product, so the address keeps working after a rename, and an address with
 * another slug is sent to the one it has now.
 */
const KEY = /^[0-9a-f]{8}$/;
export const productKey = (id: string): string => id.slice(0, 8).toLowerCase();
export const isProductKey = (value: string): boolean => KEY.test(value);
/** The ids a key can be the start of, as a range the primary key answers. */
export const keyRange = (key: string): { from: string; to: string } => ({ from: `${key}-0000-0000-0000-000000000000`, to: `${key}-ffff-ffff-ffff-ffffffffffff` });

/** A person's words as a `LIKE` pattern that finds them anywhere: their own `%`, `_` and `\` are letters, not wildcards. */
export const likePattern = (words: string): string => `%${words.replace(/[\\%_]/g, (letter) => `\\${letter}`)}%`;

/** What a shopper typed, as it is searched: one line, trimmed, bounded. Null: too short to search. */
export function searchWords(typed: string | undefined): string | null {
  const words = (typed ?? "").replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX);
  return words.length >= SEARCH_MIN ? words : null;
}

/** `specId:choiceId` pairs of a list's address, grouped: a product must have one of the choices asked of each spec. */
const PAIR = /^([0-9a-f-]{36}):([\w-]{1,64})$/i;
export function specFilters(pairs: readonly string[] | undefined): Map<string, string[]> {
  const bySpec = new Map<string, string[]>();
  for (const pair of (pairs ?? []).slice(0, MAX_SPEC_FILTERS)) {
    const match = PAIR.exec(pair);
    if (!match) continue;
    const [, specId, choiceId] = match as unknown as [string, string, string];
    bySpec.set(specId.toLowerCase(), [...(bySpec.get(specId.toLowerCase()) ?? []), choiceId]);
  }
  return bySpec;
}

interface PricedVariant {
  price: number | null;
  salePrice: number | null;
  stock: number | null;
}

/** What a discount a page shows takes off one piece at this price (commerce/discounts.md). None: nothing. */
export type PageOff = (unitPrice: number) => number;

/**
 * What a variant sells at now, and the price crossed out beside it when that is lower: its sale
 * price, then a discount a page shows (`off`), with its own price crossed out. A variant with no
 * price is not for sale.
 */
export function shownPrice(variant: Pick<PricedVariant, "price" | "salePrice">, off?: PageOff): { price: number; compareAt: number | null } | null {
  if (variant.price === null) return null;
  const onSale = variant.salePrice !== null && variant.salePrice < variant.price;
  const selling = onSale ? variant.salePrice! : variant.price;
  const price = selling - (off ? off(selling) : 0);
  return { price, compareAt: price < variant.price ? variant.price : null };
}

/** Whether one can be bought: a counted number above zero. The number itself never leaves the API. */
export const isAvailable = (variant: Pick<PricedVariant, "price" | "stock">): boolean => variant.price !== null && variant.stock !== null && variant.stock > 0;

/**
 * A product in a list: its lowest price (and whether its variants differ, so the page says
 * "from"), the crossed-out price of that variant, and whether any variant can be bought.
 */
export function listPrice(variants: readonly PricedVariant[], off?: PageOff): { price: number | null; compareAt: number | null; from: boolean; available: boolean } {
  const shown = variants.flatMap((variant) => shownPrice(variant, off) ?? []);
  if (shown.length === 0) return { price: null, compareAt: null, from: false, available: false };
  const lowest = shown.reduce((least, next) => (next.price < least.price ? next : least));
  return { price: lowest.price, compareAt: lowest.compareAt, from: shown.some((next) => next.price !== lowest.price), available: variants.some(isAvailable) };
}

/**
 * The variant a list's card adds to the cart by itself: a product with one variant that can be
 * bought and no question that must be answered. Null: the shopper chooses on the product's page.
 */
export function quickBuyVariant(variants: ReadonlyArray<{ id: string; price: number | null; stock: number | null }>, mustAnswer: boolean): string | null {
  const [only] = variants;
  return only && variants.length === 1 && !mustAnswer && isAvailable(only) ? only.id : null;
}

/** How many pages a list of this many has; an empty list has one, which says it is empty. */
export const pagesOf = (total: number): number => Math.max(1, Math.ceil(total / STORE_LIST_PAGE));
