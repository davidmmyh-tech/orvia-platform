import type { Locale } from "./locale";

/** Every locale holds the same keys. */
export type Messages<Keys extends string> = Record<Locale, Record<Keys, string>>;

/** The keys of a catalog, or of a union of catalogs. */
export type KeysOf<M> = M extends Messages<infer Keys> ? Keys : never;

/**
 * One namespace of messages, usually one module's. Keys are written without the
 * namespace and come out prefixed: `defineMessages("staff", { en: { title } })`
 * gives `staff.title`. English is the source; Arabic must have exactly the same
 * keys, so a missing or extra translation is a type error.
 */
export function defineMessages<
  const Namespace extends string,
  const En extends Record<string, string>,
>(
  namespace: Namespace,
  messages: { en: En; ar: { [K in keyof En]: string } },
): Messages<`${Namespace}.${Extract<keyof En, string>}`> {
  const prefix = (catalog: Record<string, string>) =>
    Object.fromEntries(Object.entries(catalog).map(([key, text]) => [`${namespace}.${key}`, text]));
  return {
    en: prefix(messages.en),
    ar: prefix(messages.ar),
  } as Messages<`${Namespace}.${Extract<keyof En, string>}`>;
}

/** Combine catalogs into one. Two catalogs defining the same key is a bug, so it throws. */
export function mergeMessages<const Catalogs extends readonly Messages<string>[]>(
  ...catalogs: Catalogs
): Messages<KeysOf<Catalogs[number]>> {
  const merged: Messages<string> = { en: {}, ar: {} };
  for (const catalog of catalogs) {
    for (const key of Object.keys(catalog.en)) {
      if (key in merged.en) throw new Error(`Duplicate message key "${key}"`);
    }
    Object.assign(merged.en, catalog.en);
    Object.assign(merged.ar, catalog.ar);
  }
  return merged as Messages<KeysOf<Catalogs[number]>>;
}
