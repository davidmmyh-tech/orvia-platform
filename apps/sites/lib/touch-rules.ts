import { isLinkCode, readTouch, TOUCH_SECONDS, writeTouch } from "@orvistra/templates";

/**
 * Where a store's visitor came from (docs/features/commerce/tracked-links.md): a tracked link or a
 * search engine, remembered for 7 days in one cookie on the store's own host. The last one known
 * wins; a visit from anywhere else never erases it. The cookie names the source, never the person. Pure.
 */
export const TOUCH_COOKIE = "orvistra_touch";

const GOOGLE = /^(?:www\.|m\.)?google(?:\.com?)?\.[a-z]{2,3}$/;
const SEARCH_HOSTS = new Set(["bing.com", "duckduckgo.com", "ecosia.org", "search.brave.com", "yandex.com", "yandex.ru", "baidu.com", "startpage.com", "qwant.com"]);

/** Whether a page of a search engine's results sent the visitor: its host only, never another of its services. */
export function fromSearch(referer: string | null): boolean {
  if (!referer) return false;
  let host: string;
  try {
    host = new URL(referer).hostname.toLowerCase();
  } catch {
    return false;
  }
  return GOOGLE.test(host) || SEARCH_HOSTS.has(host.replace(/^www\./, "")) || /(?:^|\.)search\.yahoo\.com$/.test(host);
}

export interface Came {
  /** The code in the address, if any. */
  link: string | null;
  /** The page was reached from outside the store. */
  entry: boolean;
  referer: string | null;
  /** What the cookie holds now. */
  cookie: string | undefined;
  now: Date;
}

/** The visitor's source as it stands with this page, and whether the page changed it (the cookie is then written). */
export function touchNow({ link, entry, referer, cookie, now }: Came): { touch: string | null; changed: boolean } {
  if (isLinkCode(link)) return { touch: writeTouch({ kind: "link", code: link, at: now }), changed: true };
  if (entry && fromSearch(referer)) return { touch: writeTouch({ kind: "search", at: now }), changed: true };
  return { touch: touchOf(cookie, now), changed: false };
}

/** What the cookie says, as the API is told it: null for one that is too old or not a touch at all. */
export const touchOf = (cookie: string | undefined, now: Date): string | null => (cookie && readTouch(cookie, now) ? cookie : null);

/** The cookie. Read by the server only, and by no other store's host. */
export const touchCookie = (touch: string, secure: boolean): string => [`${TOUCH_COOKIE}=${touch}`, "Path=/", `Max-Age=${String(TOUCH_SECONDS)}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
