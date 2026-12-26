import { type NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE, pathFor } from "@orvistra/content";
import { firstLocale } from "./lib/first-locale";

/**
 * Which language an English page opens in (lib/first-locale.ts): the header's switch, remembered in
 * the locale cookie, else the browser's language. Arabic sends the visitor to the page's Arabic
 * twin. Arabic addresses are never changed (a shared link opens as sent, with the switch back to
 * English). Runs on the English pages only (config.matcher).
 */
export function proxy(request: NextRequest): NextResponse {
  const locale = firstLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  // The page itself is the same for everyone; only whether it redirects depends on the visitor.
  if (locale === "en") return NextResponse.next({ headers: { vary: "Accept-Language, Cookie" } });

  const slug = request.nextUrl.pathname.replace(/^\/+|\/+$/g, "");
  const to = new URL(pathFor("ar", slug) + request.nextUrl.search, request.url);
  // Where it leads depends on the visitor: never kept by a cache.
  return NextResponse.redirect(to, { status: 307, headers: { "cache-control": "private, no-store" } });
}

/** The English pages that have an Arabic twin under /ar. */
export const config = { matcher: ["/", "/privacy", "/terms", "/refund", "/contact", "/plan"] };
