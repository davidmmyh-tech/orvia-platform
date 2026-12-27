import { DEMO_HOME, DEMO_LANGUAGE, DEMO_LANGUAGES, demoPath, demoRequest, isDemoHost } from "./demo-rules";
import { ownHostOf, slugOfHost, storePath } from "./host-rules";
import type { PreviewLookup } from "./preview-lookup";
import { isPreviewHost, previewPath, previewRequest } from "./preview-rules";
import { splitLanguage } from "@orvistra/templates";
import type { Lookup, StoreLanguages } from "./store-lookup";
import { CATALOG_PREFIX, LIST_API, MEDIA_PREFIX, MISSING_PATH, PRODUCT_API, routeOf } from "./store-routes";

/**
 * What the proxy does with a request (docs/features/sites/request-path.md): send it to its store's
 * pages, to a preview's, or refuse it. A host is never served another store's pages, because the
 * store's segment always comes from the host and is always written, whatever path was asked for.
 * The preview host serves a store only by its token, and only for looking
 * (docs/features/sites/preview.md).
 */
export type Decision =
  /** `missing`: no route answers the path, so the store's own "not found" page is shown, with a 404. */
  | { kind: "rewrite"; slug: string; storeId: string; pathname: string; missing: boolean }
  | { kind: "preview"; storeId: string; pathname: string; missing: boolean }
  /** A page of the sample store in one template (docs/features/sites/demo.md). */
  | { kind: "demo"; pathname: string; missing: boolean }
  /** A form sent on the demo host: the page it leads to is shown, and nothing is done. */
  | { kind: "seeOther"; to: string }
  /**
   * The store is at another host (without a port): an address it gave up, or its address on the
   * stores domain once it has its own domain. `forGood`: a browser and a search engine may
   * remember it. Not so from a domain of its own that is not in use now: it may be again.
   */
  | { kind: "moved"; toHost: string; forGood: boolean }
  /** The store's default language asked for under its code: the page's one address is without it. `kept`: a browser may remember it (never in a preview). */
  | { kind: "redirect"; to: string; kept: boolean }
  /** The app's own route for the API (`/api/revalidate`), on a host that is no store's. */
  | { kind: "internal" }
  /** `notice`: the page that says why, or null when the answer has no body. */
  | { kind: "refuse"; status: 403 | 404; notice: null }
  | { kind: "refuse"; status: 404; notice: "noStore" | "noPreview" }
  | { kind: "refuse"; status: 429; notice: "tooMany" }
  | { kind: "refuse"; status: 503; notice: "down" | "unavailable"; retryAfterSeconds: number };

/** What a visitor is told to wait when the lookup is down. */
export const LOOKUP_RETRY_SECONDS = 30;
/** What a visitor, and a search engine, is told to wait for a store that is unavailable (publishing.md). */
export const UNAVAILABLE_RETRY_SECONDS = 3600;
/** Where the API tells this app to forget a store. Reached only on a host that is no store's, and guarded by the internal key. */
export const REVALIDATE_PATH = "/api/revalidate";
/** The container's health check. On a host that is no store's, like the route above. */
export const HEALTH_PATH = "/api/health";
/** The app's own routes: served only where the host is no store's (inside the server), never on a store's address. */
const OWN_PATHS = new Set([REVALIDATE_PATH, HEALTH_PATH]);

const LOOKING = new Set(["GET", "HEAD"]);

/**
 * Where a path of a store is inside the app (docs/features/sites/templates.md, "Languages"). A
 * page always gets its language written: the store's default one for a path with none, the other
 * for a path under its code. The default language's own code is not an address of its own: it is
 * sent to the path without it, permanently, which is also what keeps old addresses working when
 * a store changes its default language. A language the store does not have is "not found".
 */
type Placed = { pathname: string; missing: boolean } | { redirectTo: string };
/** A document's place under its language: a catalog page under the catalog's own prefix, a path no route answers at the one "not found". */
const inside = (route: ReturnType<typeof routeOf>, rest: string): string => (route === "catalog" ? `${CATALOG_PREFIX}${rest}` : route === "page" ? (rest === "/" ? "" : rest) : MISSING_PATH);
export function place(pathname: string, store: StoreLanguages, where: "public" | "preview" | "demo"): Placed {
  const asked = splitLanguage(pathname);
  if (asked.language === null) {
    const route = routeOf(pathname, where);
    // A picture or a call: one address whatever the language.
    if (route === "plain") return { pathname, missing: false };
    return { pathname: `/${store.language}${inside(route, pathname)}`, missing: route === null };
  }
  if (asked.language === store.language) return { redirectTo: asked.rest };
  const served = store.languages.includes(asked.language);
  const found = served ? routeOf(asked.rest, where) : null;
  // A picture or a call has no language: under one it is "not found".
  const route = found === "plain" ? null : found;
  return { pathname: `/${served ? asked.language : store.language}${inside(route, asked.rest)}`, missing: route === null };
}

export interface Asked {
  host: string | null;
  pathname: string;
  method: string;
}

export interface Lookups {
  /** By slug, or by a merchant's own hostname. */
  store: (name: string) => Promise<Lookup>;
  preview: (token: string) => Promise<PreviewLookup>;
}

export async function decide({ host, pathname, method }: Asked, storesDomain: string, lookups: Lookups): Promise<Decision> {
  if (isDemoHost(host, storesDomain)) {
    // The sample store, in code: no lookup, and nothing that changes anything. A product's form leads to the sample cart.
    const asked = demoRequest(pathname);
    const looking = LOOKING.has(method.toUpperCase());
    if (asked.kind === "add") return method.toUpperCase() === "POST" ? { kind: "seeOther", to: `/${asked.template}${asked.language === DEMO_LANGUAGE ? "" : `/${asked.language}`}/cart` } : { kind: "refuse", status: 404, notice: null };
    if (!looking) return { kind: "refuse", status: 403, notice: null };
    if (asked.kind === "root") return { kind: "redirect", to: DEMO_HOME, kept: false };
    if (asked.kind === "unknown") return { kind: "refuse", status: 404, notice: "noStore" };
    // A sample list, or one product's choices, for its page in the browser, as a store's own (`LIST_API`, `PRODUCT_API`).
    if (asked.rest === LIST_API || asked.rest === PRODUCT_API) return { kind: "demo", pathname: demoPath(asked.template, asked.rest), missing: false };
    // A sample picture: one address whatever the language, answered from the template's own files.
    if (asked.rest.startsWith(MEDIA_PREFIX)) return { kind: "demo", pathname: demoPath(asked.template, asked.rest), missing: false };
    const placed = place(asked.rest || "/", { language: DEMO_LANGUAGE, languages: DEMO_LANGUAGES }, "demo");
    if ("redirectTo" in placed) return { kind: "redirect", to: `/${asked.template}${placed.redirectTo === "/" ? "" : placed.redirectTo}`, kept: false };
    return { kind: "demo", pathname: demoPath(asked.template, placed.pathname), missing: placed.missing };
  }
  if (isPreviewHost(host, storesDomain)) {
    // A preview is for looking: nothing that changes anything is let through, whatever the token.
    if (!LOOKING.has(method.toUpperCase())) return { kind: "refuse", status: 403, notice: null };
    const asked = previewRequest(pathname);
    if (asked === null) return { kind: "refuse", status: 404, notice: "noPreview" };
    const found = await lookups.preview(asked.token);
    if (found.kind === "unknown") return { kind: "refuse", status: 404, notice: "noPreview" };
    if (found.kind === "limited") return { kind: "refuse", status: 429, notice: "tooMany" };
    if (found.kind === "down") return { kind: "refuse", status: 503, notice: "down", retryAfterSeconds: LOOKUP_RETRY_SECONDS };
    const placed = place(asked.rest || "/", found, "preview");
    if ("redirectTo" in placed) return { kind: "redirect", to: `/${asked.token}${placed.redirectTo === "/" ? "" : placed.redirectTo}`, kept: false };
    return { kind: "preview", storeId: found.id, pathname: previewPath(asked.token, placed.pathname), missing: placed.missing };
  }

  // Not a store's host, or a first label no slug can be: refused before any lookup.
  const askedSlug = slugOfHost(host, storesDomain);
  if (askedSlug === null && OWN_PATHS.has(pathname)) return { kind: "internal" };
  const ownHost = askedSlug === null ? ownHostOf(host, storesDomain) : null;
  const name = askedSlug ?? ownHost;
  if (name === null) return { kind: "refuse", status: 404, notice: "noStore" };
  const found = await lookups.store(name);
  if (found.kind === "unknown") return { kind: "refuse", status: 404, notice: "noStore" };
  if (found.kind === "down") return { kind: "refuse", status: 503, notice: "down", retryAfterSeconds: LOOKUP_RETRY_SECONDS };
  // Published and not to be shown now: every path of the store says so, with the status a search engine waits on.
  if (found.kind === "unavailable") return { kind: "refuse", status: 503, notice: "unavailable", retryAfterSeconds: UNAVAILABLE_RETRY_SECONDS };
  const onPlatform = (slug: string): string => `${slug}.${storesDomain.toLowerCase()}`;
  if (found.kind === "moved") return { kind: "moved", toHost: found.host ?? onPlatform(found.to), forGood: true };
  // One store, one address: any other host of its leads to it, every path, robots.txt and the sitemap included.
  if (found.host !== ownHost) return { kind: "moved", toHost: found.host ?? onPlatform(found.slug), forGood: found.host !== null };
  const { slug } = found;
  const looking = LOOKING.has(method.toUpperCase());
  const placed = place(pathname, found, "public");
  // Only looking is sent on or answered with the store's "not found" page; a call to nothing gets the bare status.
  if ("redirectTo" in placed) return looking ? { kind: "redirect", to: placed.redirectTo, kept: true } : { kind: "refuse", status: 404, notice: null };
  if (placed.missing && !looking) return { kind: "refuse", status: 404, notice: null };
  return { kind: "rewrite", slug, storeId: found.id, pathname: storePath(slug, placed.pathname), missing: placed.missing };
}
