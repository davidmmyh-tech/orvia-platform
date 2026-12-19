import type { Locale } from "@orvistra/i18n";

const WEBSITE_URL = import.meta.env.VITE_WEBSITE_URL ?? "http://localhost:3000";

/** The public website's home in the given language: English at the root, Arabic under /ar. */
export function websiteHref(locale: Locale): string {
  return new URL(locale === "ar" ? "/ar" : "/", WEBSITE_URL).toString();
}
