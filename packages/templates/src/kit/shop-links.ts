import type { CatalogView, ShownPage } from "./catalog.ts";
import type { StoreTextKey } from "./view-types.ts";

/**
 * The ways into the store's shop that are no page of its menu (docs/features/sites/templates.md,
 * "The shop in every template"): its search, the shopper's account and the cart. Which of them a
 * page has, and where they lead, is decided here once; a template only places them and draws them
 * in its own look, so a new one reaches every template at once. The products are an entry of the
 * menu (`menu.ts`), in the place the merchant gave them.
 */
export const SHOP_LINK_KEYS = ["search", "account", "cart"] as const;
export type ShopLinkKey = (typeof SHOP_LINK_KEYS)[number];

export interface ShopLink {
  key: ShopLinkKey;
  label: string;
  href: string;
  current: boolean;
  /** One visitor's own page (their cart, their account): never followed by a search engine. */
  nofollow: boolean;
}

const LABELS: Record<ShopLinkKey, StoreTextKey> = { search: "nav.search", account: "nav.account", cart: "nav.cart" };

/** The shop's links for one page, in their order: the search once the store shows a product; the account and the cart where it takes orders (a public store, never a preview). */
export function shopLinks({ catalog, page, text }: { catalog: CatalogView | null; page: ShownPage; text: (key: StoreTextKey) => string }): ShopLink[] {
  if (!catalog) return [];
  const hrefs: Record<ShopLinkKey, string | null> = { search: catalog.open ? catalog.searchHref : null, account: catalog.accountHref, cart: catalog.cartHref };
  return SHOP_LINK_KEYS.flatMap((key) => {
    const href = hrefs[key];
    return href ? [{ key, label: text(LABELS[key]), href, current: key === "search" && page === "search", nofollow: key !== "search" }] : [];
  });
}
