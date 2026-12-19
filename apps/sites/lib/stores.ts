import "server-only";
import { lookupCache } from "./cache";
import { type ApiCall, callApi } from "./storefront-api";
import { type FindStore, forget, type Found, languagesIn, type Lookup, lookupStore } from "./store-lookup";
import { UnknownHosts } from "./unknown-hosts";

/**
 * One list for the process. The proxy and the routes are built apart and each would load this
 * file again with a list of its own: the route that forgets a slug must reach the list the proxy reads.
 */
const shared = globalThis as typeof globalThis & { [UNKNOWN_KEY]?: UnknownHosts };
const UNKNOWN_KEY = Symbol.for("orvistra.sites.unknown-hosts");
const unknown = (shared[UNKNOWN_KEY] ??= new UnknownHosts());

/**
 * Asks the API what a slug leads to. Anything but an answer or "nowhere" is the lookup being down.
 * `page`: the question is asked while a page is rendered for the cache, where only a call that may
 * itself be kept is allowed.
 */
export async function findStore(slug: string, page?: ApiCall["page"]): Promise<Found | null> {
  const res = await callApi(`/stores/by-slug/${encodeURIComponent(slug)}`, { page });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Store lookup answered ${String(res.status)}`);
  const { data } = (await res.json()) as { data: { kind: string; id: string | null; movedTo: string | null; language?: unknown; languages?: unknown } };
  const languages = languagesIn(data);
  if (data.kind === "store" && data.id && languages) return { kind: "store", id: data.id, ...languages };
  if (data.kind === "unavailable" && data.id) return { kind: data.kind, id: data.id };
  if (data.kind === "moved" && data.movedTo) return { kind: "moved", to: data.movedTo };
  // A kind this version does not know: not shown, and not called missing.
  throw new Error("Store lookup answered a kind this app does not know");
}

const find: FindStore = (slug) => findStore(slug);

/** What a slug leads to, for the proxy and the routes: asked on every request, so remembered. */
export const resolveStore = (slug: string): Promise<Lookup> => lookupStore(slug, { cache: lookupCache(), find, unknown });

/** Forgets what these slugs lead to (a store was published, unpublished or moved). */
export const forgetStores = (slugs: readonly string[]): Promise<void> => forget(slugs, { cache: lookupCache(), unknown });
