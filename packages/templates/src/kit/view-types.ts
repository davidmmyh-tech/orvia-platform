import type { ReactElement } from "react";
import type { PictureFacts, StoreFacts } from "./facts.ts";
import type { Language } from "./localized.ts";
import type { Link, PageKey } from "./pages.ts";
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
] as const;
export type StoreTextKey = (typeof STORE_TEXT_KEYS)[number];

export interface ShownPicture {
  src: string;
  /** The same picture at other widths, as an `img` takes them, when the store's pictures have public copies. */
  srcSet?: string;
  width: number | null;
  height: number | null;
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
  page: PageKey | "notFound";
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
