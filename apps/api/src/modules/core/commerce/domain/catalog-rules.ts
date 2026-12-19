/**
 * The catalog's bounds and small rules (docs/features/commerce/catalog.md): texts in the store's
 * languages, money, currencies and addresses. Pure: no database, no clock.
 */
export const CATALOG_LANGUAGES = ["en", "ar"] as const;
export type CatalogLanguage = (typeof CATALOG_LANGUAGES)[number];
/** A text in each language; empty where it is not written. */
export type LocalText = Record<CatalogLanguage, string>;

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const OPTION_NAME_MAX = 40;
export const VALUE_LABEL_MAX = 40;
export const CATEGORY_NAME_MAX = 60;
export const ALT_MAX = 160;
export const SKU_MAX = 64;
export const SLUG_MAX = 80;
/** A product's kinds of choice, and the combinations it may keep (owner, 2026-12-19). */
export const MAX_OPTIONS = 3;
export const MAX_VARIANTS = 100;
export const MAX_VALUES = 50;
export const MAX_PICTURES = 12;
export const MAX_CATEGORIES = 100;
/** The largest amount, in minor units, and the largest stock: both fit a database integer with room to add. */
export const MONEY_MAX = 1_000_000_000;
export const STOCK_MAX = 1_000_000;
export const LIST_PAGE = 30;

/** A stored text as `{ en, ar }`, whatever the column holds: a missing or odd value is an empty text. */
export function textOf(value: unknown): LocalText {
  const from = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return { en: typeof from.en === "string" ? from.en : "", ar: typeof from.ar === "string" ? from.ar : "" };
}

/** Trimmed, with runs of spaces as one. */
export const tidy = (text: string): string => text.replace(/\s+/g, " ").trim();
/** What a person typed over what was there: a language left out keeps its text. */
export const tidyText = (text: { en?: string; ar?: string } | undefined, before: LocalText = { en: "", ar: "" }): LocalText => ({
  en: text?.en === undefined ? before.en : tidy(text.en),
  ar: text?.ar === undefined ? before.ar : tidy(text.ar),
});
export const isWritten = (text: LocalText): boolean => CATALOG_LANGUAGES.some((language) => text[language] !== "");
/** The text in a language, or the one it has. */
export const inLanguage = (text: LocalText, language: CatalogLanguage): string => text[language] || text[language === "en" ? "ar" : "en"];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isCatalogSlug = (value: string): boolean => value.length <= SLUG_MAX && SLUG.test(value);
/** An address to start from: the Latin letters and digits of a text, hyphenated. `fallback` when nothing is left (an Arabic title). */
export function slugFrom(text: string, fallback: string): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX - 8)
    .replace(/-+$/, "");
  return slug || fallback;
}
/** The first of `base`, `base-2`, `base-3`… that is not taken. */
export function freeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base}-${String(n)}`)) return `${base}-${String(n)}`;
}

/** Every currency this runtime knows (ISO 4217). */
export const CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf("currency"));
export const isCurrency = (value: string): boolean => CURRENCIES.has(value);
/** How many digits follow the point: 2 for most, 0 or 3 for some. An amount is always whole minor units. */
export const minorUnits = (currency: string): number => new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** The currency to offer first for a store's country. A suggestion only: the person chooses. */
const BY_COUNTRY: Record<string, string> = { EG: "EGP", SA: "SAR", AE: "AED", KW: "KWD", QA: "QAR", BH: "BHD", OM: "OMR", JO: "JOD", MA: "MAD", TN: "TND", DZ: "DZD", IQ: "IQD", LB: "LBP", LY: "LYD", GB: "GBP", US: "USD", CA: "CAD", TR: "TRY" };
const EURO = new Set(["DE", "FR", "IT", "ES", "NL", "BE", "AT", "IE", "PT", "FI", "GR"]);
export const suggestCurrency = (country: string | null): string => (country ? (BY_COUNTRY[country] ?? (EURO.has(country) ? "EUR" : "USD")) : "USD");

/**
 * What the merchant keeps from one unit: the price it sells at, minus what making it costs.
 * Null where no cost or no price was given: never a guess.
 */
export const keepsPerUnit = (variant: { price: number | null; salePrice: number | null; cost: number | null }): number | null =>
  variant.price === null || variant.cost === null ? null : (variant.salePrice ?? variant.price) - variant.cost;

/** A store's specs, a product's buyer fields and its formatted sections. */
export const MAX_SPECS = 30;
export const MAX_CHOICES = 50;
export const SPEC_NAME_MAX = 60;
export const SPEC_TEXT_MAX = 200;
export const MAX_BUYER_FIELDS = 5;
export const BUYER_LABEL_MAX = 80;
/** The longest answer a buyer field may take, and what it takes when nothing is said. */
export const BUYER_ANSWER_MAX = 500;
export const BUYER_ANSWER_DEFAULT = 120;
export const MAX_SECTIONS = 10;
export const SECTION_TITLE_MAX = 80;
