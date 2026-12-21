/**
 * Where a store's visitor came from (docs/features/commerce/tracked-links.md): what a tracked link
 * carries, and the one cookie the store's host keeps for it. The sites app writes the cookie and
 * the API reads it, both with these rules. It says the source and when, never who. Pure.
 */

/** The parameter a tracked link carries its code in. The proxy removes it before the page is looked up. */
export const LINK_PARAM = "via";
/** A link's code: letters and digits, drawn at random (`TrackedLinks` in the API). */
export const LINK_CODE_LENGTH = 10;
const CODE = new RegExp(`^[a-z2-7]{${String(LINK_CODE_LENGTH)}}$`);
export const isLinkCode = (value: unknown): value is string => typeof value === "string" && CODE.test(value);

/** A page of a store with a link's code on it. */
export function trackedUrl(address: string, code: string): string {
  const url = new URL(address);
  url.searchParams.set(LINK_PARAM, code);
  return url.toString();
}

/** How long a source is remembered: an order within this many days of it is credited to it. */
export const TOUCH_DAYS = 7;
export const TOUCH_SECONDS = TOUCH_DAYS * 24 * 60 * 60;

/** What a visitor came by last: a tracked link, by its code, or a search engine. Anything else is not kept. */
export type Touch = { kind: "link"; code: string; at: Date } | { kind: "search"; at: Date };

export const writeTouch = (touch: Touch): string => [touch.kind, ...(touch.kind === "link" ? [touch.code] : []), String(Math.floor(touch.at.getTime() / 1000))].join(".");

/** The touch a text holds, or null: not one, older than `TOUCH_DAYS`, or from a time that has not come. */
export function readTouch(value: string | null | undefined, now: Date): Touch | null {
  const parts = (value ?? "").split(".");
  const seconds = parts.at(-1) ?? "";
  if (!/^\d{9,11}$/.test(seconds)) return null;
  const at = new Date(Number(seconds) * 1000);
  const age = (now.getTime() - at.getTime()) / 1000;
  // A minute of slack: two servers' clocks are never quite the same.
  if (age > TOUCH_SECONDS || age < -60) return null;
  if (parts.length === 2 && parts[0] === "search") return { kind: "search", at };
  const code = parts[1];
  if (parts.length === 3 && parts[0] === "link" && isLinkCode(code)) return { kind: "link", code, at };
  return null;
}
