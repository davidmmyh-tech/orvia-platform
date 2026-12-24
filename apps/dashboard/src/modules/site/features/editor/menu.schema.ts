import {
  customMenuKey,
  type Language,
  MENU_PAGES,
  type MenuPage,
  orderMenu,
  textIn,
} from "@orvistra/templates";

/**
 * The rows of the menu's order in the editor (sites/templates.md, "The menu"): the store's own
 * pages, its products and the custom pages in its menu, in the store's order (`orderMenu`, the
 * same rule its pages are drawn with). Pure.
 */
export type MenuRow =
  { key: string; page: MenuPage } | { key: string; title: string; isPublic: boolean };

export interface MenuPageRef {
  slug: string;
  title: { en: string; ar: string };
  inMenu: boolean;
  state: "draft" | "public" | "changed";
}

export function menuRows(
  order: readonly string[],
  pages: readonly MenuPageRef[],
  language: Language,
  defaultLanguage: Language,
): MenuRow[] {
  const own: MenuRow[] = MENU_PAGES.map((page) => ({ key: page, page }));
  const custom: MenuRow[] = pages
    .filter((page) => page.inMenu)
    .map((page) => ({
      key: customMenuKey(page.slug),
      title: textIn(page.title, language, defaultLanguage) || page.slug,
      isPublic: page.state !== "draft",
    }));
  return orderMenu([...own, ...custom], order);
}
