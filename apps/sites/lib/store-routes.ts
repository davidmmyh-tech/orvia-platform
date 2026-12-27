import { catalogRouteOf, customSlugOf, ORDER_PAGE_PATH, pageOfPath } from "@orvistra/templates";
import { CHAT_API, CHAT_CONTACT_API, CHAT_LINES_API, CHAT_TICKET_API, chatPictureOf } from "./chat-rules";

/** Where a store's pictures are served from, under its own host (and under the token in a preview). */
export const MEDIA_PREFIX = "/media/";
/** Where a visitor reports the store. Not in a preview: nothing is sent from one. */
export const REPORT_PATH = "/report";
/** A shopper's cart, the checkout and a placed order (docs/features/commerce/checkout.md): the platform's pages, on a public store only. */
export const CART_PATH = "/cart";
export const CHECKOUT_PATH = "/checkout";
export const ORDER_PATH = ORDER_PAGE_PATH;
/** A shopper's account in the store, and Orvistra's words on what it keeps (docs/features/commerce/shopper-accounts.md). */
export const ACCOUNT_PATH = "/account";
export const ACCOUNT_PRIVACY_PATH = "/account/privacy";
const ORDER_PAGES = new Set([CART_PATH, CHECKOUT_PATH, ORDER_PATH, ACCOUNT_PATH, ACCOUNT_PRIVACY_PATH]);
/**
 * The one address inside the app that every path no route answers is sent to, so a store's "not
 * found" page is rendered and kept once, not once for each address somebody makes up.
 */
export const MISSING_PATH = "/-/missing";
/**
 * Where the catalog's pages (products, a category, one product, search) and the custom ones live inside the app: apart
 * from the kept pages, because they read the address's parameters and are drawn for each visit
 * (docs/features/commerce/storefront-catalog.md). Never an address a visitor can ask for.
 */
export const CATALOG_PREFIX = "/-/catalog";
/** Where a store's page asks for one of its lists in the browser (`app/[store]/api/products`, docs/features/commerce/storefront-catalog.md). */
export const LIST_API = "/api/products";
/** Where a card's dialog asks for one product's choices (`app/[store]/api/product`, `AddInPlace`). */
export const PRODUCT_API = "/api/product";
/** How many items the shopper's cart holds, asked by the browser for the mark on the cart's link (`app/[store]/api/cart/count`). */
export const CART_COUNT_API = "/api/cart/count";
/** Where the contact page's form sends a shopper's message (`app/[store]/api/messages`, docs/features/sites/messages.md). */
export const MESSAGES_API = "/api/messages";
/** The calls a store's page makes to its own host (`app/[store]/api`). A new route is added here. */
const API_PATHS = new Set(["/api/reports", MESSAGES_API, CHAT_API, CHAT_LINES_API, CHAT_CONTACT_API, CHAT_TICKET_API, "/api/store", "/api/cart", "/api/orders", "/api/account", LIST_API, PRODUCT_API, CART_COUNT_API]);
/** What a search engine asks a store's host for (docs/features/sites/seo.md): one of each per host, whatever the language. */
export const SITEMAP_PATH = "/sitemap.xml";
export const ROBOTS_PATH = "/robots.txt";
const CRAWLER_PATHS = new Set([SITEMAP_PATH, ROBOTS_PATH]);

/**
 * What answers this path of a store (docs/features/sites/templates.md), or null: "not found",
 * decided here so the answer carries a real 404, the app's own routes (`/api/health`,
 * `/api/revalidate`) included, which no store's host reaches.
 *
 * `page`: a document, which exists in each of the store's languages (one of the pages every
 * store has, or the platform's report page on a public store). `catalog`: a document too, one of
 * the catalog's or a custom page, drawn for each visit; whether its product, category or page exists is the page's to find out. `plain`: a picture or a call the
 * page makes, which has one address whatever the language. `demo`: the sample store (docs/features/sites/demo.md).
 */
export function routeOf(pathname: string, where: "public" | "preview" | "demo"): "page" | "catalog" | "plain" | null {
  if (pageOfPath(pathname || "/") !== null) return "page";
  if (catalogRouteOf(pathname) !== null || customSlugOf(pathname) !== null) return "catalog";
  if (pathname.startsWith(MEDIA_PREFIX)) return where === "demo" ? null : "plain";
  // The demo store (demo.md) has a sample cart and checkout to look at, and nothing else of the platform's.
  // So does a store's preview (editor.md, "Every page"): a sample cart that acts on nothing.
  if (where === "demo" || where === "preview") return pathname === CART_PATH || pathname === CHECKOUT_PATH ? "page" : null;
  return pathname === REPORT_PATH || ORDER_PAGES.has(pathname) ? "page" : API_PATHS.has(pathname) || CRAWLER_PATHS.has(pathname) || chatPictureOf(pathname) !== null ? "plain" : null;
}
