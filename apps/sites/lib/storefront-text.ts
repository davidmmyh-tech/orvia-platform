import { createTranslator, dirFor, type Locale, storefrontMessages, type StorefrontKey, type Translator } from "@orvistra/i18n";

/** The platform's own text on a store's pages, in the store's language (`storefront.*` in `@orvistra/i18n`). */
export function storefrontText(language: Locale): { t: Translator<StorefrontKey>; lang: Locale; dir: "ltr" | "rtl" } {
  return { t: createTranslator(storefrontMessages, language), lang: language, dir: dirFor(language) };
}
