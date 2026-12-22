import { catalogPath, isPreviewPlace, type Language, languagePrefix, PAGE_KEYS, pagePath, type PreviewPlace, type ShownPage, type TemplateUses } from "@orvistra/templates";
import { CART_PATH, CHECKOUT_PATH } from "./store-routes";

/** Where each page a preview can show is, inside the store: its path with no language and no token. */
export type PreviewPlaces = Partial<Record<PreviewPlace, string>>;

/** An address no page of any store is at (`routeOf`): the template's "not found" page, as a visitor at a wrong address gets it. */
const NOT_FOUND_PATH = "/-/not-found";

/**
 * The pages a store's preview can be sent to from the editor (docs/features/sites/editor.md,
 * "Every page"), and where each is. The store's own pages always; the catalog's only as its
 * template uses them (`uses`), a category and a product only when there is one to show (the
 * first of each); the cart and the checkout, which a preview fills with a sample; and the
 * template's "not found" page. Pure: what the store has is read by the caller.
 */
export function previewPlaces(uses: TemplateUses, has: { category: string | null; product: { slug: string; key: string } | null }): PreviewPlaces {
  const places: PreviewPlaces = Object.fromEntries(PAGE_KEYS.map((page) => [page, pagePath(page)]));
  // A list where the store offers one; a store selling one product has its product's page alone.
  if (uses.products === "list") places.products = catalogPath({ page: "products" });
  if (uses.categories && has.category) places.category = catalogPath({ page: "category", slug: has.category });
  if (has.product) places.product = catalogPath({ page: "product", ...has.product });
  if (uses.search) places.search = catalogPath({ page: "search" });
  places.cart = CART_PATH;
  places.checkout = CHECKOUT_PATH;
  places.notFound = NOT_FOUND_PATH;
  return places;
}

/** The place a page of the preview is, or null: a custom page, an account's or an order's has none. */
export const placeOf = (page: ShownPage): PreviewPlace | null => (isPreviewPlace(page) ? page : null);

/** A place's address in one of the store's languages, under the preview's token. */
export function placeAddress(base: string, path: string, language: Language, defaultLanguage: Language): string {
  const prefix = `${base}${languagePrefix(language, defaultLanguage)}`;
  return path === "/" ? prefix || "/" : `${prefix}${path}`;
}
