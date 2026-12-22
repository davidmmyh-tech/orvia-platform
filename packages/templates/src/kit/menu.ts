import type { PageKey } from "./pages.ts";

/**
 * The store's top menu (docs/features/sites/templates.md, "The menu"): its own pages, its
 * products and the custom pages the merchant put in it, in the order the merchant chose. The
 * order is the store's, kept with its site content (`site.menu`), so every template draws the
 * same menu and changing template keeps it. The ways into the shop that are no page of the menu
 * (search, account, cart) and the language switch keep their place in each template.
 */
export const MENU_PAGES = ["home", "products", "about", "contact"] as const satisfies ReadonlyArray<PageKey | "products">;
export type MenuPage = (typeof MENU_PAGES)[number];
/** An entry as the order names it: one of the menu's pages, or a custom page by its address. */
export type MenuKey = MenuPage | `page:${string}`;

const CUSTOM_PREFIX = "page:";
export const customMenuKey = (slug: string): MenuKey => `${CUSTOM_PREFIX}${slug}`;
export const isMenuKey = (value: string): value is MenuKey => (MENU_PAGES as readonly string[]).includes(value) || (value.startsWith(CUSTOM_PREFIX) && value.length > CUSTOM_PREFIX.length);

/**
 * The entries in the store's order: those the order names first, as it names them, then the rest
 * in the order they came (a page put in the menu since joins at its end). An entry the order
 * names that is not there (a page taken out of the menu, no products yet) is passed over.
 */
export function orderMenu<T extends { key: string }>(entries: readonly T[], order: readonly string[]): T[] {
  const rank = new Map(order.map((key, index) => [key, index] as const));
  return entries
    .map((entry, index) => ({ entry, at: rank.get(entry.key) ?? order.length + index }))
    .sort((a, b) => a.at - b.at)
    .map(({ entry }) => entry);
}
