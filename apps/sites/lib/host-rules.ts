/**
 * From a request's host to its store's slug, and the address the store's pages live at inside the
 * app. Pure: no settings, no lookups (docs/features/sites/request-path.md).
 */
import { LINK_PARAM } from "@orvistra/templates";

/**
 * The shape of a slug: a DNS label. A filter before any lookup, so a made-up host costs nothing;
 * it mirrors the API's rule (apps/api/src/modules/core/sites/domain/slug-rules.ts), which still decides.
 */
const SLUG_MAX_LENGTH = 63;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const looksLikeSlug = (value: string): boolean => value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value);

/**
 * The slug in `<slug>.<stores domain>`, or null for any other host: another domain, the bare
 * domain, a deeper subdomain, or a first label that is not a slug. The port is ignored.
 */
export function slugOfHost(host: string | null | undefined, storesDomain: string): string | null {
  if (!host) return null;
  const name = host.toLowerCase().replace(/:\d+$/, "");
  const suffix = `.${storesDomain.toLowerCase()}`;
  if (!name.endsWith(suffix)) return null;
  const label = name.slice(0, -suffix.length);
  return looksLikeSlug(label) ? label : null;
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
/** The shape of a hostname on the internet: labels with dots, the last one no number. A filter before any lookup, like `looksLikeSlug`. */
export function looksLikeHostname(value: string): boolean {
  const labels = value.split(".");
  return value.length <= 253 && labels.length > 1 && labels.every((label) => label.length <= 63 && LABEL.test(label)) && !/^\d+$/.test(labels.at(-1)!);
}

/** A host as a name: lowercase, without its port or a final dot. */
export const hostName = (host: string): string => host.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

/**
 * The hostname a merchant may have connected as their store's own (docs/features/sites/own-domains.md),
 * or null for what cannot be one: anything on the stores domain, an address in numbers, a name with no dot.
 */
export function ownHostOf(host: string | null | undefined, storesDomain: string): string | null {
  if (!host) return null;
  const name = hostName(host);
  const ours = storesDomain.toLowerCase();
  return name === ours || name.endsWith(`.${ours}`) || !looksLikeHostname(name) ? null : name;
}

/** Where a store's page lives inside the app. The store's segment is never in the address a visitor sees. */
export const storePath = (slug: string, pathname: string): string => `/${slug}${pathname === "/" ? "" : pathname}`;

/**
 * The same page on another host: where a visitor of an address a store left is sent. The port
 * stays as it was asked for.
 */
export function movedLocation(protocol: "http" | "https", host: string, toHost: string, pathname: string, search: string): string {
  return `${protocol}://${toHost}${/:\d+$/.exec(host)?.[0] ?? ""}${pathname}${search}`;
}

/** Parameters that only say where a visitor came from. Removed before the page is looked up, so every such link shares one cached page. */
const TRACKING_PARAMS = new Set(["fbclid", "gclid", "gbraid", "wbraid", "msclkid", "ttclid", "twclid", "igshid", "mc_cid", "mc_eid"]);
const TRACKING_PREFIX = "utm_";
/** A tracked link's code, read by the proxy before it goes (docs/features/commerce/tracked-links.md). */
const OWN_PARAM = LINK_PARAM;

export function removeTracking(search: URLSearchParams): void {
  for (const key of [...search.keys()]) {
    const name = key.toLowerCase();
    if (name.startsWith(TRACKING_PREFIX) || TRACKING_PARAMS.has(name) || name === OWN_PARAM) search.delete(key);
  }
}
