import { COUNTRY, type Locale } from "@orvistra/content";

/**
 * Which language a visitor sees first, from their country (decided 2026-12-20; plan 14 stage 3
 * replaces it with the browser's language and the switch for everyone):
 * - Egypt: Arabic first, with the switch to English (remembered).
 * - Everyone else: English, no switch to Arabic.
 * Prices are in EGP for everyone (plan 14).
 * An Arabic address still opens for whoever has it (shared links, search engines), and an
 * Arabic page always offers the way back to English.
 *
 * The country is Cloudflare's CF-IPCountry header: display only, never what anyone pays (the
 * payment checks the card's country, billing/subscriptions-and-payments.md), never stored or logged.
 * Pure: the proxy and the pages both call it with the header they read.
 */

export const COUNTRY_HEADER = "cf-ipcountry";

/**
 * Locally there is no Cloudflare: LANDING_DEV_COUNTRY (e.g. EG) stands in for the header,
 * outside production only.
 */
function countryOf(header: string | null): string | null {
  if (header) return header;
  return process.env.NODE_ENV === "production" ? null : (process.env.LANDING_DEV_COUNTRY ?? null);
}

/** Whether the visitor is in Egypt. */
export function inEgypt(header: string | null): boolean {
  return countryOf(header)?.trim().toUpperCase() === COUNTRY;
}

/** The language a visitor gets first: Arabic in Egypt, English elsewhere. */
export function firstLocale(egypt: boolean): Locale {
  return egypt ? "ar" : "en";
}

/** Whether the header offers the other language: always on an Arabic page, on an English one only in Egypt. */
export function offersLanguageSwitch(egypt: boolean, locale: Locale): boolean {
  return locale === "ar" || egypt;
}
