export type Locale = "en" | "ar";

export const locales: readonly Locale[] = ["en", "ar"] as const;

export const defaultLocale: Locale = "en";

/** localStorage key that remembers the user's language in the apps. */
export const LOCALE_STORAGE_KEY = "orvistra-locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}
