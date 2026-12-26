import "server-only";
import { settings } from "./settings";

/**
 * The one way this app talks to the API: /v1/storefront/* on the internal network, with the
 * internal key (docs/features/sites/request-path.md). The header names are the API's
 * (apps/api/src/common/security/internal-key.ts); the API reads the store and the shopper's
 * address only next to a valid key.
 */
const INTERNAL_KEY_HEADER = "x-orvistra-internal-key";
export const STORE_ID_HEADER = "x-orvistra-store-id";
const SHOPPER_IP_HEADER = "x-orvistra-shopper-ip";
/** The shopper's cart, from its cookie on the store's host (docs/features/commerce/checkout.md). */
const CART_TOKEN_HEADER = "x-orvistra-cart";
/** The token in the shopper's chat cookie (docs/features/sites/messages.md). */
const CHAT_TOKEN_HEADER = "x-orvistra-chat";
/** The shopper's session, from its account cookie on the store's host (docs/features/commerce/shopper-accounts.md). */
const SHOPPER_SESSION_HEADER = "x-orvistra-shopper";
/** Where the visitor came from, from the touch cookie on the store's host (docs/features/commerce/tracked-links.md). */
const TOUCH_HEADER = "x-orvistra-touch";
/** Where the proxy placed the request inside the app: read by a "not found" page, which is told nothing else about the store it is for. */
export const PLACED_HEADER = "x-orvistra-placed";

/** Headers a visitor must never be able to send on to a page or the API. The proxy removes them from every request. */
export const INTERNAL_HEADERS = [INTERNAL_KEY_HEADER, STORE_ID_HEADER, SHOPPER_IP_HEADER, PLACED_HEADER, CART_TOKEN_HEADER, CHAT_TOKEN_HEADER, SHOPPER_SESSION_HEADER, TOUCH_HEADER];

/** How long one call may take before the visitor is told to come back. */
const API_TIMEOUT_MS = 5000;

export interface ApiCall {
  method?: string;
  /** The store the call is for. Left out only when finding which store a host is. */
  storeId?: string;
  /** The shopper the call is made for. Left out when a page is rendered for the cache: no one is asking. */
  shopperIp?: string | null;
  /** The token in the shopper's cart cookie. */
  cartToken?: string | null;
  /** The token in the shopper's chat cookie. */
  chatToken?: string | null;
  /** The token in the shopper's account cookie: a signed-in shopper's cart is their account's. */
  shopperSession?: string | null;
  /** The source the visitor came by, for a visit, a cart or an order. */
  touch?: string | null;
  body?: BodyInit | null;
  contentType?: string | null;
  /** For a page's data: how long it is kept and the tags that clear it. Left out: never kept. */
  page?: { tags: string[]; seconds: number };
  /** The visitor's own `Range` header, passed on as it was sent: a player asking for one part of a video. */
  range?: string | null;
  /** The answer is a long stream (a video): only its start is timed, never the sending of it. */
  stream?: boolean;
}

export function callApi(path: string, { method = "GET", storeId, shopperIp, cartToken, chatToken, shopperSession, touch, body, contentType, page, range, stream }: ApiCall = {}): Promise<Response> {
  const { apiUrl, internalKey } = settings();
  const headers = new Headers({ [INTERNAL_KEY_HEADER]: internalKey, accept: "application/json" });
  if (storeId) headers.set(STORE_ID_HEADER, storeId);
  if (shopperIp) headers.set(SHOPPER_IP_HEADER, shopperIp);
  if (cartToken) headers.set(CART_TOKEN_HEADER, cartToken);
  if (chatToken) headers.set(CHAT_TOKEN_HEADER, chatToken);
  if (shopperSession) headers.set(SHOPPER_SESSION_HEADER, shopperSession);
  if (touch) headers.set(TOUCH_HEADER, touch);
  if (contentType) headers.set("content-type", contentType);
  if (range) headers.set("range", range);
  // A stream is given the same time to start answering, and then as long as the visitor takes to read it.
  const starting = stream ? new AbortController() : null;
  const late = starting ? setTimeout(() => starting.abort(), API_TIMEOUT_MS) : null;
  const asked = fetch(`${apiUrl}/v1/storefront${path}`, {
    method,
    headers,
    body,
    signal: starting ? starting.signal : AbortSignal.timeout(API_TIMEOUT_MS),
    ...(page ? { next: { tags: page.tags, revalidate: page.seconds } } : { cache: "no-store" as const }),
  });
  return late ? asked.finally(() => clearTimeout(late)) : asked;
}
