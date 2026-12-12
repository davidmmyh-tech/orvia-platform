import type { Locale } from "./types.ts";

export type { AgentRef, ContactPage, LandingContent, LegalDocument, Locale, LocalizedText, TaskTone } from "./types.ts";
export { defaultLocale, isLocale, LOCALE_COOKIE, localizeHref, locales, pathFor } from "./types.ts";
export { localContent } from "./local.ts";
export * from "./schemas.ts";
export * from "./billing.ts";
export { localPackages } from "./packages.ts";

/**
 * The landing reads published content through apps/landing/lib/content.ts (from the CMS API,
 * cached by Next). This package holds the shapes, the local copy and the helpers.
 */

/** Pick the text for a locale from a LocalizedText value. */
export function t(text: Record<Locale, string>, locale: Locale): string {
  return text[locale];
}
