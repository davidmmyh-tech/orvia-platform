import type { ReactElement, ReactNode } from "react";
import type { CartPageView } from "./cart.ts";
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
  "contact.label",
  "contact.phone",
  "contact.whatsapp",
  "contact.email",
  "contact.address",
  "contact.map",
  "contact.hours",
  "contact.closed",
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
  "catalog.more",
  "catalog.offers",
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
  "pick.title",
  "pick.details",
  "pick.loading",
  "pick.failed",
  "pick.close",
  "cart.added",
  "cart.added.sample",
  "cart.view",
  "cart.retry",
  "cart.problem.product_unavailable",
  "cart.problem.not_enough_stock",
  "cart.problem.store_not_open",
  "cart.problem.rate_limited",
  "cart.problem.failed",
  "model.label",
  "model.hint",
  "model.sample",
  "nav.cart",
  "nav.account",
  "nav.search",
  "page.buy",
  "page.chat",
  "page.video",
  "video.label",
  "video.play",
  "video.unmute",
  "video.mute",
  "page.offerOver",
  "page.offerSoon",
] as const;
export type StoreTextKey = (typeof STORE_TEXT_KEYS)[number];

export interface MenuItem {
  /** What the store's order names it by: `home`, `products`, `about`, `contact`, or `page:<slug>`. */
  key: string;
  label: string;
  href: string;
  current: boolean;
}

export interface ShownPicture {
  src: string;
  /** The same picture at other widths, as an `img` takes them, when the store's pictures have public copies. */
  srcSet?: string;
  width: number | null;
  height: number | null;
}

/** A 3D model as a template is handed it: a GLB file's address. */
export interface ShownModel {
  src: string;
  /** The template's sample model, standing in for one the store has not chosen yet: only in a preview, and labelled so (editor.md). */
  sample?: boolean;
}

/** A video of the store as a template is handed it: an MP4 file's address, the picture shown before it plays, and its size. */
export interface ShownVideo {
  src: string;
  /** The video's own first picture. Null: it has none, and the template shows its own picture or nothing until it plays. */
  poster: ShownPicture | null;
  width: number;
  height: number;
  /** It has sound (music, a voice). It still starts muted: the visitor turns the sound on (`StoreVideo`). Absent: none. */
  sound?: boolean;
}

/** What a live block shows, ready to draw: texts in the page's language, prices written, links as addresses. */
export type PageBlockView =
  | { block: "product"; card: ProductCardView }
  | { block: "buy"; href: string; available: boolean }
  | { block: "products"; items: ProductCardView[] }
  | { block: "discount"; title: string; code: string | null; lines: string[]; state: "active" | "scheduled" | "over" }
  | { block: "chat"; href: string }
  /** A video another host plays (`src`: its player's address), or one of the store's own (`video`). */
  | { block: "video"; src: string }
  | { block: "video"; video: ShownVideo };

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
  /**
   * The store's top menu, whole and in the store's order (`menu.ts`): its home, products (once it
   * shows some), about and contact pages, and the custom pages the merchant put in it. A template
   * draws it as it is handed.
   */
  menu: MenuItem[];
  /** A path inside the store, as a merchant's own text names it (`/about`), as this visitor must ask for it. */
  address: (path: string) => string;
  /** This page in the store's other languages, for the switch. Empty in a store with one language. */
  alternates: Array<{ language: Language; href: string }>;
  /** The address of one of the store's pages, or of a link setting, as this visitor must ask for it. */
  href: (to: PageKey | Link) => string;
  /** A picture setting's file, or null when the store has no such picture (deleted, or never there). */
  picture: (fileId: string | null) => ShownPicture | null;
  /**
   * A model setting's file (`model` fields): where the browser loads it from, or null when none is
   * set. The platform serves only a model the store's settings name; one that does not load leaves
   * the viewer's picture in its place.
   */
  model: (fileId: string | null) => ShownModel | null;
  /**
   * A video setting's file (`video` fields): where the browser loads it from, with its poster and
   * size, or null when none is set or the store has no such video any more. Drawn with the kit's
   * `StoreVideo`. The platform serves only a video the store's settings or pages name.
   */
  video: (fileId: string | null) => ShownVideo | null;
  /** One of the platform's fixed words, in the page's language. */
  text: (key: StoreTextKey) => string;
  /**
   * On one of the platform's own pages (`isPlatformPage`): that page, drawn whole by the platform
   * (its own `<main>`). The template puts it between its header and footer, as it is, and draws
   * no main of its own. Null on every other page.
   */
  platform?: ReactNode;
  /**
   * On the cart page: the shopper's cart, ready to draw (`cart.ts`). A template that draws its own
   * cart reads it, with the kit's forms (`cart-parts.tsx`); one that does not places `platform`,
   * the kit's plain cart. Null on every other page.
   */
  cart?: CartPageView | null;
  /**
   * On the contact page: the platform's message form (`contact-form.tsx`), ready, in the store's
   * look. Every template places it under the ways to reach the store, as it is handed. Null on
   * every other page, and while the store takes no messages (docs/features/sites/messages.md).
   */
  contact?: ReactNode;
}

export interface TemplateView<S> {
  /** One page of a store, whole: its header and footer too. */
  Page: (props: ViewProps<S>) => ReactElement;
  /** The store's look, for what the platform draws around the template (its own footer, the report page). */
  theme: (settings: S, facts: StoreFacts) => ResolvedTheme;
}
