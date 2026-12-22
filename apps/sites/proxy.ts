import { LINK_PARAM } from "@orvistra/templates";
import { type NextFetchEvent, type NextRequest, NextResponse } from "next/server";
import { DEMO_HEADERS } from "./lib/demo-rules";
import { movedLocation, removeTracking } from "./lib/host-rules";
import { noticeLocale, noticePage } from "./lib/notice-page";
import { PREVIEW_HEADERS, previewFraming } from "./lib/preview-rules";
import { resolvePreview } from "./lib/previews";
import { decide } from "./lib/request-path";
import { settings } from "./lib/settings";
import { shopperIp } from "./lib/shopper-request";
import { INTERNAL_HEADERS, PLACED_HEADER, STORE_ID_HEADER } from "./lib/storefront-api";
import { resolveStore } from "./lib/stores";
import { TOUCH_COOKIE, touchCookie, touchNow } from "./lib/touch-rules";
import { visitOf } from "./lib/visit-rules";
import { countVisit } from "./lib/visits";

/** How long a browser may remember where an old address leads: the store may move again, or take the address back. */
const MOVED_CACHE_SECONDS = 3600;

/**
 * Every request starts here (docs/features/sites/request-path.md): the host says which store it is for,
 * and the request is rewritten to that store's pages at `/<slug>/…`. Always rewritten, so one
 * store's pages can never be reached under another store's host; the store's segment never shows
 * in the address. On the preview host the token in the address says which store, and the request
 * goes to `/preview/<token>/…` (docs/features/sites/preview.md). A store that is not to be shown,
 * and a host that is no store's, get a page that says so with its real status
 * (docs/features/sites/publishing.md). On the demo host the template in the address says which
 * sample store, read from code (docs/features/sites/demo.md). The rules are in `lib/request-path.ts`.
 */
export async function proxy(request: NextRequest, event: NextFetchEvent): Promise<NextResponse> {
  const { storesDomain, trustedProxies, editorOrigins } = settings();
  const host = request.headers.get("host");
  const decision = await decide({ host, pathname: request.nextUrl.pathname, method: request.method }, storesDomain, {
    store: resolveStore,
    preview: (token) => resolvePreview(token, shopperIp(request.headers.get("x-forwarded-for"), trustedProxies)),
  });
  if (decision.kind === "internal") return NextResponse.next();
  if (decision.kind === "refuse") {
    const headers: Record<string, string> = { "cache-control": "no-store", "x-robots-tag": "noindex" };
    if (decision.status === 503) headers["retry-after"] = String(decision.retryAfterSeconds);
    if (decision.notice === null) return new NextResponse(null, { status: decision.status, headers });
    // The page is in the language the browser asks for: no store's language is known here.
    const page = noticePage(decision.notice, noticeLocale(request.headers.get("accept-language")));
    return new NextResponse(page, { status: decision.status, headers: { ...headers, "content-type": "text/html; charset=utf-8", vary: "accept-language" } });
  }
  // The scheme the visitor used: the proxy in front says it, or this server was asked directly.
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwarded === "https" || forwarded === "http" ? forwarded : request.nextUrl.protocol === "https:" ? "https" : "http";
  if (decision.kind === "moved") {
    const location = movedLocation(protocol, host ?? "", decision.toHost, request.nextUrl.pathname, request.nextUrl.search);
    return decision.forGood
      ? new NextResponse(null, { status: 301, headers: { location, "cache-control": `public, max-age=${String(MOVED_CACHE_SECONDS)}` } })
      : new NextResponse(null, { status: 302, headers: { location, "cache-control": "no-store" } });
  }

  if (decision.kind === "seeOther") return new NextResponse(null, { status: 303, headers: { location: `${protocol}://${host ?? ""}${decision.to}`, "cache-control": "no-store" } });

  if (decision.kind === "redirect") {
    // The same page on the host that was asked, at its one address.
    const kept: Record<string, string> = decision.kept ? { "cache-control": `public, max-age=${String(MOVED_CACHE_SECONDS)}` } : PREVIEW_HEADERS;
    return new NextResponse(null, { status: 301, headers: { location: `${protocol}://${host ?? ""}${decision.to}${request.nextUrl.search}`, ...kept } });
  }

  const url = request.nextUrl.clone();
  url.pathname = decision.pathname;
  removeTracking(url.searchParams);
  // What only this app may say to the API is never taken from a visitor.
  const headers = new Headers(request.headers);
  for (const name of INTERNAL_HEADERS) headers.delete(name);
  headers.set(PLACED_HEADER, decision.pathname);
  // A path no route answers shows the store's own "not found" page, and says 404.
  const status = decision.missing ? { status: 404 } : {};
  if (decision.kind === "rewrite") {
    // A public store's page a person asked for is a visit counted, after the answer (docs/features/commerce/sales.md).
    const visit = decision.missing ? null : visitOf({ method: request.method, pathname: request.nextUrl.pathname, host, headers: request.headers });
    const response = NextResponse.rewrite(url, { request: { headers }, ...status });
    if (visit) {
      // Where they came from, remembered on this host for the order they may place (docs/features/commerce/tracked-links.md).
      const { touch, changed } = touchNow({ link: request.nextUrl.searchParams.get(LINK_PARAM), entry: visit.entry, referer: request.headers.get("referer"), cookie: request.cookies.get(TOUCH_COOKIE)?.value, now: new Date() });
      if (touch && changed) response.headers.append("set-cookie", touchCookie(touch, protocol === "https"));
      event.waitUntil(countVisit(decision.storeId, visit, touch, shopperIp(request.headers.get("x-forwarded-for"), trustedProxies)));
    }
    return response;
  }

  if (decision.kind === "demo") {
    const response = NextResponse.rewrite(url, { request: { headers }, ...status });
    for (const [name, value] of Object.entries(DEMO_HEADERS)) response.headers.set(name, value);
    return response;
  }

  // A preview: the store this proxy found goes to the page in a header only it can write.
  headers.set(STORE_ID_HEADER, decision.storeId);
  const response = NextResponse.rewrite(url, { request: { headers }, ...status });
  for (const [name, value] of Object.entries(PREVIEW_HEADERS)) response.headers.set(name, value);
  response.headers.set("content-security-policy", previewFraming(editorOrigins));
  return response;
}

/** Everything but the build's own files, which belong to no store. A store's `/api/…` routes are covered. */
export const config = { matcher: ["/((?!_next/static/|_next/image/).*)"] };
