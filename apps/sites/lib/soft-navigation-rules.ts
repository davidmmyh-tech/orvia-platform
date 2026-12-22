/**
 * Which of a store's own links and forms open in place (docs/features/commerce/storefront-catalog.md,
 * "In place"): the browser's own way stays underneath, so a page with no script still works. Pure.
 */

/** Addresses that are not pages: pictures, the store's calls, and what search engines read. Left to the browser. */
const NOT_PAGES = [/\/media\//, /(^|\/)api\//, /\/sitemap\.xml$/, /\/robots\.txt$/];

export interface SoftTarget {
  /** Where to go, on this host. */
  to: string;
  /** The same page told something else (a filter, a sort, another page of the list): stay where the reader is. */
  keepScroll: boolean;
}

/** Where a link or a form leads, if it is a page of this store to open in place; null leaves it to the browser. */
export function softTarget(address: URL, here: URL): SoftTarget | null {
  if (address.origin !== here.origin) return null;
  if (NOT_PAGES.some((pattern) => pattern.test(address.pathname))) return null;
  // Only the part after "#" changes: the browser moves to it on its own.
  if (address.pathname === here.pathname && address.search === here.search && address.hash !== "") return null;
  return { to: `${address.pathname}${address.search}${address.hash}`, keepScroll: address.pathname === here.pathname };
}

/** A search or filter form's address, as the browser would make it: every field it sends, the pressed button's included. */
export function formAddress(action: URL, fields: Iterable<[string, FormDataEntryValue]>): URL {
  const address = new URL(action);
  const query = new URLSearchParams();
  for (const [name, value] of fields) if (typeof value === "string") query.append(name, value);
  address.search = query.toString();
  address.hash = "";
  return address;
}

/** A page that comes within this long shows no bar: nothing flickers on a fast or kept page. */
export const PROGRESS_AFTER_MS = 150;
/** A page still on its way after this long is asked for the browser's own way (a full load), so a stalled answer never leaves the shopper waiting on a bar. */
export const STALLED_MS = 12_000;

/**
 * How far the bar is drawn, 0–1, this long after the move began: it starts with a little, runs
 * fast then slower, and never reaches the end before the page has come (at most 0.92). The bar
 * says something is happening, not how much is left, as nobody knows that.
 */
export function progressAt(elapsedMs: number): number {
  const time = Math.max(0, elapsedMs - PROGRESS_AFTER_MS);
  return 0.12 + 0.8 * (1 - Math.exp(-time / 2200));
}
