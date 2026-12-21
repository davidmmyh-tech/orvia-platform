import { catalogRouteOf, customSlugOf, pageOfPath, splitLanguage, type VisitPage } from "@orvistra/templates";
import { CART_PATH, CHECKOUT_PATH, ORDER_PATH } from "./store-routes";

/**
 * Which page a visitor saw, for the store's visits (docs/features/commerce/sales.md). Pure. Counted
 * only for a person who asked for a page: not a robot, not a link preview, not a prefetch, not a
 * picture or a call the page makes. A visit is a page reached from outside the store: the page it
 * came from, if the browser says, is on another host. Nothing about the person is kept.
 */
/** Robots, link previews and tools: what no person asks with. An empty agent is counted as one. */
const NOT_A_PERSON = /bot|crawl|spider|slurp|scrape|preview|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|curl|wget|python|java\/|go-http|node-fetch|axios|headless|lighthouse|pingdom|uptime|monitor/i;

/** Whether a person's browser asks, as far as it says. */
export const isPerson = (agent: string | null): boolean => Boolean(agent) && !NOT_A_PERSON.test(agent!);

export interface VisitAsked {
  method: string;
  /** The path asked for, with its language. */
  pathname: string;
  host: string | null;
  headers: { get(name: string): string | null };
}

export function visitOf({ method, pathname, host, headers }: VisitAsked): { page: VisitPage; entry: boolean } | null {
  if (method.toUpperCase() !== "GET") return null;
  if (!isPerson(headers.get("user-agent"))) return null;
  // A prefetch or a page's own data request is not a page seen.
  if (headers.get("next-router-prefetch") || headers.get("rsc") || /prefetch|prerender/i.test(headers.get("purpose") ?? headers.get("sec-purpose") ?? "")) return null;
  const page = pageKind(splitLanguage(pathname).rest);
  if (!page) return null;
  return { page, entry: !fromHost(headers.get("referer"), host) };
}

function pageKind(rest: string): VisitPage | null {
  const path = rest || "/";
  const page = pageOfPath(path);
  if (page !== null) return page === "home" ? "home" : "page";
  const catalog = catalogRouteOf(path);
  if (catalog !== null) return catalog.page;
  if (customSlugOf(path) !== null) return "page";
  if (path === CART_PATH) return "cart";
  if (path === CHECKOUT_PATH) return "checkout";
  if (path === ORDER_PATH) return "order";
  return null;
}

/** Whether the page came from the same host: one move inside the store, not a visit. */
function fromHost(referer: string | null, host: string | null): boolean {
  if (!referer || !host) return false;
  try {
    return new URL(referer).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
