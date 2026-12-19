"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, pathFor, type Locale } from "@orvistra/content";

/** English page slugs that have an Arabic twin under /ar. */
const SLUGS = ["", "privacy", "terms", "contact"];

/**
 * Runs in the browser only. The pages stay fully static; this just moves a
 * visitor who chose Arabic before to the Arabic version of the page they opened.
 * Explicit /ar URLs are never changed.
 */
export function LocalePreference() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const slug = pathname.replace(/^\/+|\/+$/g, "");
    if (!SLUGS.includes(slug)) return;

    const choice = readCookie(LOCALE_COOKIE) as Locale | null;
    if (choice === "ar") {
      router.replace(pathFor("ar", slug));
    }
  }, [pathname, router]);

  return null;
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match?.[1] ?? null;
}
