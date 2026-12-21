import { type Language, LANGUAGES } from "@orvistra/templates";
import type { UnknownHosts } from "./unknown-hosts";

/**
 * What a slug, or a merchant's own hostname, leads to (docs/features/sites/request-path.md,
 * publishing.md, own-domains.md). A hostname has a dot and a slug has none, so one name is enough
 * to say which. Asked on every request, so the answer is kept in the cache instance; names that
 * lead nowhere are kept in this process instead. Pure but for what it is given: the cache, the API call and the unknown list.
 *
 * `store`: public now, with the language at the root of its address and every language its pages
 * exist in, its slug (where its pages are in this app) and its own hostname while its visitors are
 * sent there. `unavailable`: published, and not to be shown now. `moved`: an address a store gave
 * up, which is public at `to`, or at its own `host`.
 */
export interface StoreLanguages {
  language: Language;
  languages: Language[];
}
export type Found = ({ kind: "store"; id: string; slug: string; host: string | null } & StoreLanguages) | { kind: "unavailable"; id: string } | { kind: "moved"; to: string; host: string | null };

const isLanguage = (value: unknown): value is Language => typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
/** A store's languages as an answer gave them, or null when it is not such an answer. The default one is always among them. */
export function languagesIn(value: { language?: unknown; languages?: unknown }): StoreLanguages | null {
  if (!isLanguage(value.language) || !Array.isArray(value.languages) || !value.languages.every(isLanguage)) return null;
  return { language: value.language, languages: [...new Set([value.language, ...value.languages])] };
}
export type Lookup = Found | { kind: "unknown" } | { kind: "down" };

/**
 * How long what a host leads to is remembered. The API works a store's state out on every ask, so
 * this is the longest a change made with no request (a period that ended, a workspace locked,
 * staff's switch) takes to show. Publishing and unpublishing clear it at once (`forget`).
 */
export const HOST_CACHE_SECONDS = 60;

export interface LookupCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, seconds: number): Promise<void>;
  del(keys: string[]): Promise<void>;
}

/** The API's answer, or null when the name leads nowhere. Throws when the API cannot be reached or answers anything else. */
export type FindStore = (name: string) => Promise<Found | null>;

export interface LookupDeps {
  /** Null when there is no cache instance: every lookup then asks the API. */
  cache: LookupCache | null;
  find: FindStore;
  unknown: UnknownHosts;
}

export const hostCacheKey = (name: string): string => `sites:host:${name}`;
const hostIn = (value: unknown): value is string | null => value === null || typeof value === "string";

/** What the cache holds, read back. Anything that is not an answer (another version's entry, a damaged one) is no entry. */
function remembered(value: string | null): Found | null {
  if (!value) return null;
  try {
    const found = JSON.parse(value) as Partial<Record<"kind" | "id" | "slug" | "host" | "to" | "language" | "languages", unknown>>;
    if (found.kind === "store" && typeof found.id === "string") {
      // An entry from before a store's languages or its own host were kept is no entry: the API is asked again.
      const languages = languagesIn(found);
      return languages && typeof found.slug === "string" && hostIn(found.host) ? { kind: "store", id: found.id, slug: found.slug, host: found.host, ...languages } : null;
    }
    if (found.kind === "unavailable" && typeof found.id === "string") return { kind: found.kind, id: found.id };
    if (found.kind === "moved" && typeof found.to === "string" && hostIn(found.host)) return { kind: "moved", to: found.to, host: found.host };
  } catch {
    // Not an answer.
  }
  return null;
}

export async function lookupStore(name: string, { cache, find, unknown }: LookupDeps): Promise<Lookup> {
  if (unknown.has(name)) return { kind: "unknown" };
  // The cache may lose any key or be away: the API is then asked, never an error for the visitor.
  const cached = remembered(cache ? await cache.get(hostCacheKey(name)).catch(() => null) : null);
  if (cached) return cached;

  let found: Found | null;
  try {
    found = await find(name);
  } catch {
    // Not known to exist and not known to be missing: the visitor is told to come back, never "not found".
    return { kind: "down" };
  }
  if (found === null) {
    unknown.add(name);
    return { kind: "unknown" };
  }
  if (cache) await cache.set(hostCacheKey(name), JSON.stringify(found), HOST_CACHE_SECONDS).catch(() => undefined);
  return found;
}

/**
 * Forgets what these names lead to, so the next request asks the API: called when a store is
 * published, unpublished, changes its address, or gains or loses its own domain. The unknown list is this process's own; another
 * copy of the app forgets a name it knew as unknown when its entry ends (`UNKNOWN_HOST_SECONDS`).
 */
export async function forget(names: readonly string[], { cache, unknown }: Pick<LookupDeps, "cache" | "unknown">): Promise<void> {
  for (const name of names) unknown.delete(name);
  if (cache && names.length > 0) await cache.del(names.map(hostCacheKey)).catch(() => undefined);
}
