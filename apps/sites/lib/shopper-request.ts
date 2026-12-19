import { isIP } from "node:net";

/**
 * Two questions about a shopper's request, answered from its headers alone
 * (docs/features/sites/request-path.md): which address it came from, and whether a changing request
 * was sent by the store's own page.
 */

/**
 * The shopper's address from `X-Forwarded-For`, counting back the proxies in front of this app
 * (`TRUST_PROXY`: 1 on the server, behind the tunnel). An entry further left was written by the client and is never
 * believed. With no proxy in front (local), the last entry is the one the server itself wrote.
 * Null when there is none or it is not an address.
 */
export function shopperIp(forwardedFor: string | null, trustedProxies: number): string | null {
  if (!forwardedFor) return null;
  const hops = forwardedFor.split(",").map((part) => part.trim());
  const entry = hops[hops.length - Math.max(trustedProxies, 1)];
  if (!entry) return null;
  const address = entry.startsWith("::ffff:") && isIP(entry.slice(7)) === 4 ? entry.slice(7) : entry;
  return isIP(address) ? address : null;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * True for a request that changes nothing, or whose `Origin` is the host it was sent to. A page
 * of another site, another store's included, cannot make a shopper's browser change this store:
 * a browser always says where such a request came from, and a request that does not say is refused.
 */
export function fromOwnOrigin(method: string, origin: string | null, host: string | null): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return true;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
