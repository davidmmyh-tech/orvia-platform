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
 * Asks the API what a slug, or a hostname that is not on the stores domain, leads to. Anything but an answer or "nowhere" is the lookup being down.
 * `page`: the question is asked while a page is rendered for the cache, where only a call that may
 * itself be kept is allowed.
 */
export async function findStore(name: string, page?: ApiCall["page"]): Promise<Found | null> {
  // A slug has no dot and a hostname always has one.
  const res = await callApi(`/stores/${name.includes(".") ? "by-host" : "by-slug"}/${encodeURIComponent(name)}`, { page });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Store lookup answered ${String(res.status)}`);
  const { data } = (await res.json()) as { data: { kind: string; id: string | null; slug: string | null; movedTo: string | null; host: string | null; language?: unknown; languages?: unknown } };
  const languages = languagesIn(data);
  if (data.kind === "store" && data.id && data.slug && languages) return { kind: "store", id: data.id, slug: data.slug, host: data.host, ...languages };
  if (data.kind === "unavailable" && data.id) return { kind: data.kind, id: data.id };
  if (data.kind === "moved" && data.movedTo) return { kind: "moved", to: data.movedTo, host: data.host };
  // A kind this version does not know: not shown, and not called missing.
  throw new Error("Store lookup answered a kind this app does not know");
}

const find: FindStore = (name) => findStore(name);

/** What a slug or an own hostname leads to, for the proxy and the routes: asked on every request, so remembered. */
export const resolveStore = (name: string): Promise<Lookup> => lookupStore(name, { cache: lookupCache(), find, unknown });

/** Forgets what these names lead to (a store was published, unpublished or moved). */
export const forgetStores = (names: readonly string[]): Promise<void> => forget(names, { cache: lookupCache(), unknown });
