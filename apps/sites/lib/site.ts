import { createTranslator, storefrontMessages, type StorefrontKey, type Translator } from "@orvistra/i18n";
import type { CartPageView } from "@orvistra/templates/view";
import {
  orderPageAddress,
  clipText,
  DEFAULT_TEMPLATE,
  defaultSettings,
  demoPictureId,
  isPolicy,
  isTemplateKey,
  customPagePath,
  customMenuKey,
  isCatalogPage,
  type Language,
  languagePrefix,
  LANGUAGES,
  type Link,
  PAGE_KEYS,
  PRODUCTS_PATH,
  type PageKey,
  pageOfPath,
  pagePath,
  type Localized,
  type PictureFacts,
  orderMenu,
  readSettings,
  readSiteContent,
  seoOf,
  type ShownPage,
  SITE_BOUNDS,
  type StoreFacts,
  type TemplateDefinition,
  type TemplateKey,
  templates,
  type TemplateUses,
  textIn,
  type VideoFacts,
} from "@orvistra/templates";
import type { CatalogView, CustomPageView, MenuItem, StoreTextKey, ViewProps } from "@orvistra/templates/view";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { type LogoPictures, logoPictures, shownPicture, shownVideo } from "./picture-addresses";
import { ACCOUNT_PATH, ACCOUNT_PRIVACY_PATH, CART_PATH, CHECKOUT_PATH, MEDIA_PREFIX, REPORT_PATH } from "./store-routes";

/** What the API answers for a store's site (`StoreSiteDto`). The facts' shape is the templates package's own. */
export interface SiteData {
  template: string;
  version: number;
  settings: unknown;
  facts: StoreFacts;
  pictures: Record<string, PictureFacts>;
  /** The 3D models its pages may show (a template's model settings): ready GLB files of the workspace. An older API does not say. */
  models?: string[];
  /** The videos its pages may show (a template's video settings): ready videos of the workspace. An older API does not say. */
  videos?: Record<string, VideoFacts>;
  /** When the store or its settings last changed. */
  updatedAt?: string;
}

/** One of the store's public custom pages, as its menu and its sitemap need it (`PublicPageRefDto`). */
export interface PageRef {
  slug: string;
  title: Localized;
  inMenu: boolean;
  listed: boolean;
  updatedAt: string;
}

/** A store's site, ready to draw. Each template's settings are its own shape, checked by its schema. */
export interface Site {
  template: TemplateKey;
  settings: unknown;
  facts: StoreFacts;
  pictures: Record<string, PictureFacts>;
  /** The 3D models its pages may show, by file id. */
  models: string[];
  /** The videos its pages may show, by file id. */
  videos: Record<string, VideoFacts>;
  /** A preview: a model setting left empty shows the template's sample model, labelled (editor.md, "A 3D model"). Never on a public page. */
  sampleModels?: boolean;
  /** The language this page is in: the store's default one at the root of its address, another under its code. */
  language: Language;
  /** When the store or its settings last changed, for its sitemap. Null: an API that does not say yet. */
  updatedAt: string | null;
  /** The store's public custom pages, in the menu's order. */
  pages: PageRef[];
}

/** The id of a template's sample model (its sample store's first), or null when it has none. Served by a preview's picture route. */
export function sampleModelOf(template: TemplateKey): string | null {
  const name = Object.entries(templates[template].demo.pictures).find(([, picture]) => picture.kind === "model")?.[0];
  return name ? demoPictureId(name) : null;
}

/**
 * Reads the API's answer with this app's own copy of the template. The two are deployed apart, so
 * they can differ for a moment: a template or a version this app does not know yet is drawn with
 * the defaults, never an error page.
 */
export function siteOf(data: SiteData, copies = false, pages: PageRef[] = []): Site {
  const template = isTemplateKey(data.template) ? data.template : DEFAULT_TEMPLATE;
  const definition = templates[template] as unknown as TemplateDefinition<unknown>;
  const settings = (template === data.template ? readSettings(definition, data.settings, data.version) : null) ?? defaultSettings(definition);
  // Without the public folder (or in a preview, where nothing is kept) no copy is named: every picture is asked for through the API.
  const pictures = copies ? data.pictures : Object.fromEntries(Object.entries(data.pictures).map(([id, { width, height }]) => [id, { width, height }]));
  const videos = copies ? (data.videos ?? {}) : withoutCopies(data.videos ?? {});
  return { template, settings, facts: data.facts, pictures, models: data.models ?? [], videos, language: data.facts.defaultLanguage, updatedAt: data.updatedAt ?? null, pages };
}

/** Videos with no copy named: each is then asked for through the API (a preview, a server with no public folder). */
export const withoutCopies = (videos: Record<string, VideoFacts>): Record<string, VideoFacts> => Object.fromEntries(Object.entries(videos).map(([id, { width, height, durationMs, sound, poster }]) => [id, { width, height, durationMs, ...(sound ? { sound } : {}), poster }]));

/**
 * The same site in the language a path asks for (the segment the proxy wrote). Anything that is
 * not one of the store's languages is its default one: the proxy has already answered such an
 * address "not found", and a kept page never trusts a segment by itself.
 */
export function inLanguage(site: Site, asked: string): Site {
  const language = LANGUAGES.find((item) => item === asked && site.facts.languages.includes(item));
  return language && language !== site.language ? { ...site, language } : site;
}

/**
 * A page's address as a visitor asks for it: on the store's host, or under `base` in a preview,
 * and under the language's code when it is not the store's default one.
 */
export function pageAddress(base: string, page: PageKey, site: Pick<Site, "language" | "facts">, language: Language = site.language): string {
  const start = `${base}${languagePrefix(language, site.facts.defaultLanguage)}`;
  return page === "home" ? start || "/" : `${start}${pagePath(page)}`;
}

/** The page a path inside the store leads to. */
export const pageAt = (segments: readonly string[] | undefined): PageKey | "notFound" => pageOfPath(`/${(segments ?? []).join("/")}`) ?? "notFound";

const storeText = (language: Language): Translator<StorefrontKey> => createTranslator(storefrontMessages, language);

/**
 * Everything a template is handed to draw one page. `base` is what comes before the store's own
 * paths in the address: nothing on its host, `/<token>` in a preview.
 */
/** What a page is handed beside the site: the store's catalog as this page shows it, the page's own path when it is one of the catalog's, and the pictures its content names. */
export interface PageExtra {
  catalog?: CatalogView | null;
  path?: string;
  pictures?: Record<string, PictureFacts>;
  custom?: CustomPageView | null;
  /** One of the platform's own pages, which the template places between its header and footer. */
  platform?: ReactNode;
  /** On the cart page: the cart, ready for a template that draws its own (`cartPageView`). */
  cart?: CartPageView | null;
  /** On the contact page: the message form, ready (`contactFormFor`), while the store takes messages. */
  contact?: ReactNode;
}

/**
 * The store's top menu as this page shows it (`orderMenu`): its home, its products once it shows
 * some, its about and contact pages, and the custom pages in its menu, in the order the merchant
 * gave them in the site's settings. Read from the settings this page is drawn with, so the
 * editor's preview follows a new order as it is made.
 */
function storeMenu(site: Site, page: ShownPage, base: string, extra: PageExtra, t: Translator<StorefrontKey>): MenuItem[] {
  const own = (key: "home" | "about" | "contact"): MenuItem => ({ key, label: t(`storefront.nav.${key}`), href: pageAddress(base, key, site), current: page === key });
  // A store selling one product shows it on its home page: no entry of its own.
  const products: MenuItem[] = extra.catalog?.open && usesOf(site).products === "list" ? [{ key: "products", label: t("storefront.nav.products"), href: extra.catalog.productsHref, current: isCatalogPage(page) && page !== "search" }] : [];
  const pages: MenuItem[] = site.pages
    .filter((item) => item.inMenu && usesOf(site).customPages)
    .map((item) => ({ key: customMenuKey(item.slug), label: textIn(item.title, site.language, site.facts.defaultLanguage), href: `${base}${languagePrefix(site.language, site.facts.defaultLanguage)}${customPagePath(item.slug)}`, current: extra.path === customPagePath(item.slug) }));
  const order = readSiteContent((site.settings as { site?: unknown } | null)?.site).menu;
  return orderMenu([own("home"), ...products, own("about"), own("contact"), ...pages], order);
}

export function viewProps(site: Site, page: ShownPage, base: string, extra: PageExtra = {}): ViewProps<unknown> {
  const t = storeText(site.language);
  const pictures = extra.pictures ? { ...site.pictures, ...extra.pictures } : site.pictures;
  const isOwn = (value: string): value is PageKey => (PAGE_KEYS as readonly string[]).includes(value);
  const inOther = (language: Language): string => (isOwn(page) ? pageAddress(base, page, site, language) : extra.path ? `${base}${languagePrefix(language, site.facts.defaultLanguage)}${extra.path}` : pageAddress(base, "home", site, language));
  const pageHref = (to: PageKey): string => pageAddress(base, to, site);
  return {
    settings: site.settings,
    facts: site.facts,
    language: site.language,
    page,
    catalog: extra.catalog ?? null,
    custom: extra.custom ?? null,
    platform: extra.platform ?? null,
    cart: extra.cart ?? null,
    contact: page === "contact" ? (extra.contact ?? null) : null,
    menu: storeMenu(site, page, base, extra, t),
    address: (path) => `${base}${languagePrefix(site.language, site.facts.defaultLanguage)}${path}`,
    // The same page in the store's other languages; a page that is not there leads to that language's home.
    alternates: site.facts.languages.filter((language) => language !== site.language).map((language) => ({ language, href: inOther(language) })),
    href: (to: PageKey | Link) => (typeof to === "string" ? pageHref(to) : to.kind === "page" ? pageHref(to.page) : to.url),
    picture: (fileId) => {
      if (!fileId || !Object.hasOwn(pictures, fileId)) return null;
      return shownPicture(base, fileId, pictures[fileId]!);
    },
    // A model is asked for by its id, like a picture with no copies: the API serves only one the settings name.
    model: (fileId) => {
      if (fileId && site.models.includes(fileId)) return { src: `${base}${MEDIA_PREFIX}${fileId}` };
      const sample = !fileId && site.sampleModels ? sampleModelOf(site.template) : null;
      return sample ? { src: `${base}${MEDIA_PREFIX}${sample}`, sample: true } : null;
    },
    // A video the settings name that is still one of the workspace's: its public copy, or through the API by its id.
    video: (fileId) => (fileId && Object.hasOwn(site.videos, fileId) ? shownVideo(base, fileId, site.videos[fileId]!) : null),
    // Every key a template may ask for has its text: the catalog's type refuses a missing one.
    text: (key: StoreTextKey) => t(`storefront.${key}`),
  };
}

/** What a page says about itself to a browser and to whoever its link is shared with. Plain data: `next`'s metadata is made from it. */
export interface PageMeta {
  title: string;
  description: string | null;
  /** The tab's icon, a phone's, and the picture shown with a shared link: made from the brand's logo, when the store has one. */
  logo: LogoPictures | null;
  /** This page's address in each of the store's languages, when it has more than one. */
  languages: Partial<Record<Language, string>>;
  /** The page's one address, which its other addresses (with a tracking tag, a trailing slash) name as the real one. Null: a page that is at no address ("not found"). */
  canonical: string | null;
  /** Where a visitor whose language the store does not have is sent: the page in the store's default language. */
  fallback: string | null;
  /** False: an address that is one way of looking at another page (a sorted or narrowed list, a search) and is not to be listed. */
  listed?: boolean;
  /** The picture shown with a shared link, in place of the logo: a product's own. */
  picture?: { url: string; width?: number; height?: number } | null;
}

/**
 * A catalog page's word about itself (docs/features/sites/seo.md). `path`: the page's own path in
 * the store, the same in every language; `canonical`: the path of its one address, which a
 * narrowed list names instead of its own.
 */
export function catalogMeta(site: Site, base: string, page: { title: string; description: string | null; path: string; canonical: string; listed: boolean; picture?: PageMeta["picture"] }): PageMeta {
  const many = site.facts.languages.length > 1;
  const at = (path: string, language: Language): string => `${base}${languagePrefix(language, site.facts.defaultLanguage)}${path}`;
  return {
    title: `${page.title} | ${site.facts.name}`,
    description: page.description ? clipText(page.description, SITE_BOUNDS.seoDescription) : site.facts.offer ? clipText(site.facts.offer, SITE_BOUNDS.seoDescription) : null,
    logo: pageMeta(site, "home", base).logo,
    canonical: at(page.canonical, site.language),
    fallback: many ? at(page.canonical, site.facts.defaultLanguage) : null,
    languages: many ? Object.fromEntries(site.facts.languages.map((language) => [language, at(page.canonical, language)])) : {},
    listed: page.listed,
    picture: page.picture ?? null,
  };
}

/**
 * `base`: what comes before the store's own paths (`/<token>` in a preview). The picture is the
 * logo as this app serves it; the addresses are paths, made whole by whoever knows the host.
 */
export function pageMeta(site: Site, page: PageKey | "notFound", base: string): PageMeta {
  const logo = site.facts.logo.main;
  const many = site.facts.languages.length > 1 && page !== "notFound";
  const definition = templates[site.template] as unknown as TemplateDefinition<unknown>;
  // What the merchant wrote for this page, or the page's name and what the store sells.
  const written = page === "notFound" ? { title: "", description: "" } : seoOf(definition, site.settings, page, site.language, site.facts.defaultLanguage);
  return {
    title: written.title || pageTitle(site, page),
    description: written.description || (site.facts.offer ? clipText(site.facts.offer, SITE_BOUNDS.seoDescription) : null),
    canonical: page === "notFound" ? null : pageAddress(base, page, site),
    fallback: many ? pageAddress(base, page, site, site.facts.defaultLanguage) : null,
    logo: logo && Object.hasOwn(site.pictures, logo) ? logoPictures(base, logo, site.pictures[logo]!) : null,
    languages: many ? Object.fromEntries(site.facts.languages.map((language) => [language, pageAddress(base, page, site, language)])) : {},
  };
}

/** Where a visitor reports the store, in the language of the page they are on. */
export const reportAddress = (site: Pick<Site, "language" | "facts">): string => `${languagePrefix(site.language, site.facts.defaultLanguage)}${REPORT_PATH}`;

/** The shopper's cart, the checkout and a placed order, in the language of the page they are on (docs/features/commerce/checkout.md). */
export const cartAddress = (site: Pick<Site, "language" | "facts">): string => `${languagePrefix(site.language, site.facts.defaultLanguage)}${CART_PATH}`;
export const checkoutAddress = (site: Pick<Site, "language" | "facts">): string => `${languagePrefix(site.language, site.facts.defaultLanguage)}${CHECKOUT_PATH}`;
export const accountAddress = (site: Pick<Site, "language" | "facts">): string => `${languagePrefix(site.language, site.facts.defaultLanguage)}${ACCOUNT_PATH}`;
/**
 * What the store's template uses of the platform's store (`uses` on its definition,
 * docs/features/sites/templates.md, "What a template uses"): a feature it leaves out is never
 * linked to, and its pages answer "not found".
 */
export const usesOf = (site: Pick<Site, "template">): TemplateUses => templates[site.template].uses;
/** Where "the products" are, as this visitor asks for them: the list, or in a store that sells one product its home page (`uses.products`). */
export const productsAddress = (base: string, site: Pick<Site, "language" | "facts" | "template">): string =>
  usesOf(site).products === "one" ? pageAddress(base, "home", site) : `${base}${languagePrefix(site.language, site.facts.defaultLanguage)}${PRODUCTS_PATH}`;
/** The shopper's account page, where the template has shoppers' accounts; null elsewhere. */
export const shopperAccountAddress = (site: Pick<Site, "language" | "facts" | "template">): string | null => (usesOf(site).accounts ? accountAddress(site) : null);
export const accountPrivacyAddress = (site: Pick<Site, "language" | "facts">): string => `${languagePrefix(site.language, site.facts.defaultLanguage)}${ACCOUNT_PRIVACY_PATH}`;
export const orderAddress = (site: Pick<Site, "language" | "facts">, reference: string, token: string): string => orderPageAddress(site.language, site.facts.defaultLanguage, reference, token);

/**
 * A page's metadata as the framework takes it. `origin` is the store's public address, or null
 * where the page has none to tell (a preview): then nothing is said about sharing it.
 */
export function storeMetadata(meta: PageMeta, site: Pick<Site, "language" | "facts">, where: { origin: string; indexable: boolean } | null): Metadata {
  const icons = meta.logo ? { icon: meta.logo.icons, apple: meta.logo.touch } : undefined;
  const base = { title: meta.title, ...(meta.description ? { description: meta.description } : {}), ...(icons ? { icons } : {}) };
  if (!where) return base;
  // A page at no address, and every page where stores are not to be listed, asks not to be.
  const listed = where.indexable && meta.canonical !== null && meta.listed !== false;
  const shared = meta.picture ?? meta.logo?.share ?? null;
  const languages = Object.keys(meta.languages).length > 0 ? { ...meta.languages, ...(meta.fallback ? { "x-default": meta.fallback } : {}) } : null;
  return {
    ...base,
    metadataBase: new URL(where.origin),
    robots: { index: listed, follow: listed },
    ...(meta.canonical ? { alternates: { canonical: meta.canonical, ...(languages ? { languages } : {}) } } : {}),
    openGraph: {
      type: "website",
      siteName: site.facts.name,
      title: meta.title,
      ...(meta.description ? { description: meta.description } : {}),
      ...(meta.canonical ? { url: meta.canonical } : {}),
      locale: localeOf(site.language, site.facts.country),
      ...(shared ? { images: [shared] } : {}),
    },
  };
}

/** A language and the store's country, as a shared link names a locale: `ar_EG`. The language alone when the store has no country. */
export const localeOf = (language: Language, country: string): string => (/^[A-Za-z]{2}$/.test(country) ? `${language}_${country.toUpperCase()}` : language);

/** What the browser's tab says: the page, then the store. The home page is the store's name alone. */
export function pageTitle(site: Site, page: PageKey | "notFound"): string {
  const t = storeText(site.language);
  const { name } = site.facts;
  if (page === "home") return name;
  const label = page === "notFound" ? t("storefront.notFound.title") : isPolicy(page) ? t(`storefront.policy.${page}`) : t(`storefront.nav.${page}`);
  return `${label} | ${name}`;
}
