import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

/**
 * What the sites app sends with every call to /v1/storefront/* (docs/features/sites/request-path.md).
 * The store id and the shopper's IP are honoured only next to a valid key, and are their own
 * headers: never mixed with the `X-Forwarded-For` hop the API trusts for everything else.
 */
export const INTERNAL_KEY_HEADER = "x-orvistra-internal-key";
export const STORE_ID_HEADER = "x-orvistra-store-id";
export const SHOPPER_IP_HEADER = "x-orvistra-shopper-ip";
/** The token in a shopper's cart cookie, forwarded by the sites app (docs/features/commerce/checkout.md). */
export const CART_TOKEN_HEADER = "x-orvistra-cart";
/** The token in a shopper's chat cookie, forwarded by the sites app (docs/features/sites/messages.md). */
export const CHAT_TOKEN_HEADER = "x-orvistra-chat";
/** The token in a shopper's account cookie, forwarded by the sites app (docs/features/commerce/shopper-accounts.md). */
export const SHOPPER_SESSION_HEADER = "x-orvistra-shopper";
/** Where a store's visitor came from, from the sites app's cookie on the store's host (docs/features/commerce/tracked-links.md). */
export const TOUCH_HEADER = "x-orvistra-touch";
/** The key's security scheme in the OpenAPI document. */
export const INTERNAL_KEY_SCHEME = "storefront_internal_key";

/** What tells one caller from another on a storefront route: the store and the shopper, never the sites app's own address. */
export const storefrontTracker = (storeId: string | undefined, shopperIp: string): string => `storefront:${storeId ?? "-"}:${shopperIp}`;

const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

/** True when the given key is one of the valid ones. Compared in constant time, whatever their lengths. */
export function keyMatches(given: string | undefined, valid: readonly (string | undefined)[]): boolean {
  if (!given) return false;
  const hashed = digest(given);
  let matches = false;
  for (const key of valid) {
    if (key && timingSafeEqual(hashed, digest(key))) matches = true;
  }
  return matches;
}

/** The shopper's address as forwarded, or null when it is missing or not an address. */
export const shopperIpOf = (header: string | undefined): string | null => (header && isIP(header) ? header : null);
