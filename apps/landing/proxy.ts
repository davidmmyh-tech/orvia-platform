import { type NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE, pathFor } from "@orvistra/content";
import { COUNTRY_HEADER, firstLocale, visitorRegion } from "./lib/region";

/**
 * Which language an English page opens in (lib/region.ts). A visitor in Egypt is sent to the
 * Arabic page, unless they chose English with the header's switch (the locale cookie). Anyone else
 * stays on the English page: there is no switch to Arabic for them, so an old choice is ignored.
 * Arabic addresses are never changed. Runs on the English pages only (config.matcher).
 */
export function proxy(request: NextRequest): NextResponse {
  const region = visitorRegion(request.headers.get(COUNTRY_HEADER));
  if (firstLocale(region) === "en") return NextResponse.next();
  if (request.cookies.get(LOCALE_COOKIE)?.value === "en") return NextResponse.next();

  const slug = request.nextUrl.pathname.replace(/^\/+|\/+$/g, "");
  const to = new URL(pathFor("ar", slug) + request.nextUrl.search, request.url);
  // Where it leads depends on the visitor: never kept by a cache.
  return NextResponse.redirect(to, { status: 307, headers: { "cache-control": "private, no-store" } });
}

/** The English pages that have an Arabic twin under /ar. */
export const config = { matcher: ["/", "/privacy", "/terms", "/contact"] };
