import { z } from "zod";

/**
 * A merchant's text, which is data per language (plan 10 shared rules, "Keys, not text"). An
 * empty string means "not written": the page then shows the store's default language's text,
 * and after that whatever the template falls back to (a fact of the store, or nothing).
 */
export const LANGUAGES = ["en", "ar"] as const;
export type Language = (typeof LANGUAGES)[number];
export type Localized = Record<Language, string>;

export const EMPTY: Localized = { en: "", ar: "" };

/** A text setting of at most `max` characters in each language. */
export const localized = (max: number, initial: Partial<Localized> = {}) =>
  z
    .object({ en: z.string().trim().max(max).default(initial.en ?? ""), ar: z.string().trim().max(max).default(initial.ar ?? "") })
    .prefault({});

/** The text in the page's language, or in the store's default language when it is not written there. */
export function textIn(value: Localized | undefined, language: Language, defaultLanguage: Language): string {
  if (!value) return "";
  return value[language] || value[defaultLanguage] || "";
}

/**
 * A store's addresses by language (plan 10, stage 5, Languages): its default language at the
 * root, the other under `/ar` or `/en`. What comes before a page's own path.
 */
export const languagePrefix = (language: Language, defaultLanguage: Language): string => (language === defaultLanguage ? "" : `/${language}`);

/** A path's leading language, when it has one, and the rest of it (never empty: the root is `/`). */
export function splitLanguage(pathname: string): { language: Language | null; rest: string } {
  const match = /^\/(en|ar)(\/.*)?$/.exec(pathname);
  return match ? { language: match[1] as Language, rest: match[2] || "/" } : { language: null, rest: pathname || "/" };
}

export const directionOf = (language: Language): "ltr" | "rtl" => (language === "ar" ? "rtl" : "ltr");
