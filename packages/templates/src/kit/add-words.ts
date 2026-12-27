import type { CatalogView } from "./catalog.ts";
import type { StoreTextKey } from "./view-types.ts";

/** The words `AddInPlace` says, which the server hands the browser once for the whole page. */
const WORDS = [
  "cart.added",
  "cart.added.sample",
  "cart.view",
  "cart.retry",
  "cart.problem.product_unavailable",
  "cart.problem.not_enough_stock",
  "cart.problem.store_not_open",
  "cart.problem.rate_limited",
  "cart.problem.failed",
  "pick.title",
  "pick.details",
  "pick.loading",
  "pick.failed",
  "pick.close",
  "product.from",
  "product.was",
  "product.quantity",
  "product.optional",
  "product.addToCart",
  "product.unavailable",
] as const satisfies readonly StoreTextKey[];
export type AddWord = (typeof WORDS)[number];
export type AddWords = Record<AddWord, string>;

/** What a page needs for `AddInPlace`, as plain data: null where nothing is bought from it. */
export function addInPlace(catalog: CatalogView | null, text: (key: StoreTextKey) => string): { words: AddWords; cartHref: string; sample: boolean } | null {
  if (!catalog?.cartHref) return null;
  return { words: Object.fromEntries(WORDS.map((key) => [key, text(key)])) as AddWords, cartHref: catalog.cartHref, sample: Boolean(catalog.cartCount && "known" in catalog.cartCount) };
}
