import type { ReactElement } from "react";
import type { CatalogView, ProductCardView, ShownPage } from "./catalog.ts";
import type { StoreFacts } from "./facts.ts";
import type { Language } from "./localized.ts";
import type { Link, PageKey } from "./pages.ts";
import type { PageNode } from "./page-tree.ts";
import type { ResolvedTheme } from "./theme.ts";

/**
 * The store's fixed words a template shows (a menu's entries, a policy's name): the platform owns
 * them, in its storefront catalog, so every template says them the same way in both languages.
 */
export const STORE_TEXT_KEYS = [
  "nav.label",
  "nav.home",
  "nav.about",
  "nav.contact",
  "policies.label",
  "policy.returns",
  "policy.shipping",
  "policy.privacy",
  "policy.terms",
  "policy.empty",
  "contact.empty",
  "notFound.title",
  "notFound.text",
  "notFound.back",
  "language.label",
  "language.en",
  "language.ar",
  "social.label",
  "announcement.label",
  "nav.products",
  "catalog.title",
  "catalog.categories",
  "catalog.all",
  "catalog.sort.label",
  "catalog.filters.label",
  "catalog.filters.clear",
  "catalog.price.label",
  "catalog.price.min",
  "catalog.price.max",
  "catalog.price.apply",
  "catalog.empty",
  "catalog.pages.label",
  "catalog.pages.previous",
  "catalog.pages.next",
  "catalog.seeAll",
  "search.label",
  "search.title",
  "search.submit",
  "search.empty",
  "search.short",
  "search.limited",
  "product.from",
  "product.was",
  "product.outOfStock",
  "product.addToCart",
  "product.addToCart.soon",
  "product.unavailable",
  "product.specs",
  "product.others",
  "product.share.label",
  "product.share.whatsapp",
  "product.share.copy",
  "product.trail.label",
  "product.pictures.label",
  "product.quantity",
  "product.optional",
  "nav.cart",
  "page.buy",
  "page.chat",
  "page.video",
  "page.offerOver",
  "page.offerSoon",
] as const;
export type StoreTextKey = (typeof STORE_TEXT_KEYS)[number];

export interface ShownPicture {
  src: string;
  /** The same picture at other widths, as an `img` takes them, when the store's pictures have public copies. */
  srcSet?: string;
  width: number | null;
  height: number | null;
}

/** What a live block shows, ready to draw: texts in the page's language, prices written, links as addresses. */
export type PageBlockView =
  | { block: "product"; card: ProductCardView }
  | { block: "buy"; href: string; available: boolean }
  | { block: "products"; items: ProductCardView[] }
  | { block: "discount"; title: string; code: string | null; lines: string[]; state: "active" | "scheduled" | "over" }
  | { block: "chat"; href: string }
  | { block: "video"; src: string };

/** A custom page as a template is handed it. */
export interface CustomPageView {
  title: string;
  tree: PageNode[];
  css: string;
  /** The language it is written in: the store's default one where it has no text in the page's. */
  language: Language;
  /** By `pageBlockKey`. A block with nothing to show (a product taken off the store) is not here and is not drawn. */
  blocks: Record<string, PageBlockView>;
}

/**
 * What the platform hands a template to draw one page. A template reads nothing else: no
 * request, no API, no other store. Plain data and pure functions, so the same markup is drawn on
 * the server for a visitor and in the browser while its owner edits (stage 5b).
 */
export interface ViewProps<S> {
  settings: S;
  facts: StoreFacts;
  /** The language of this page. */
  language: Language;
  page: ShownPage;
  /** The store's catalog as this page shows it; null on a page that was handed none (an older caller, a test). */
  catalog: CatalogView | null;
  /** The custom page this is (docs/features/sites/custom-pages.md); null on every other page. */
  custom: CustomPageView | null;
  /** The custom pages the merchant put in the store's menu, in its order. */
  menu: Array<{ label: string; href: string; current: boolean }>;
  /** A path inside the store, as a merchant's own text names it (`/about`), as this visitor must ask for it. */
  address: (path: string) => string;
  /** This page in the store's other languages, for the switch. Empty in a store with one language. */
  alternates: Array<{ language: Language; href: string }>;
  /** The address of one of the store's pages, or of a link setting, as this visitor must ask for it. */
  href: (to: PageKey | Link) => string;
  /** A picture setting's file, or null when the store has no such picture (deleted, or never there). */
  picture: (fileId: string | null) => ShownPicture | null;
  /** One of the platform's fixed words, in the page's language. */
  text: (key: StoreTextKey) => string;
}

export interface TemplateView<S> {
  /** One page of a store, whole: its header and footer too. */
  Page: (props: ViewProps<S>) => ReactElement;
  /** The store's look, for what the platform draws around the template (its own footer, the report page). */
  theme: (settings: S, facts: StoreFacts) => ResolvedTheme;
}
