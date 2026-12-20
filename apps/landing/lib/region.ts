import { type Locale, type PriceRegion, regionForCountry } from "@orvistra/content";

/**
 * Who sees what, from the visitor's country (decided 2026-12-20):
 * - Egypt: Arabic first, with the switch to English (remembered); prices in EGP only.
 * - Everyone else: English, no switch to Arabic; prices in USD only.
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

/** The visitor's price region. */
export function visitorRegion(header: string | null): PriceRegion {
  return regionForCountry(countryOf(header));
}

/** The language a visitor gets first: Arabic in Egypt, English elsewhere. */
export function firstLocale(region: PriceRegion): Locale {
  return region === "egypt" ? "ar" : "en";
}

/** Whether the header offers the other language: always on an Arabic page, on an English one only in Egypt. */
export function offersLanguageSwitch(region: PriceRegion, locale: Locale): boolean {
  return locale === "ar" || region === "egypt";
}
