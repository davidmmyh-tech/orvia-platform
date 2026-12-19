/**
 * Pure helpers the catalog's pages share: money as a person types and reads it, and a text that
 * exists in two languages. No React, no API.
 */
import type { LocalText, ProductOption, ProductVariant } from "./catalog.service";

type Language = "en" | "ar";

/** A text in the page's language, or in the other one when that is all there is. */
export function localText(text: LocalText, locale: Language): string {
  return text[locale] || text[locale === "en" ? "ar" : "en"];
}

/** Both languages as a form holds them, and what the API takes back. */
export const bothTexts = (text?: LocalText | null): LocalText => ({ en: text?.en ?? "", ar: text?.ar ?? "" });
export const isWritten = (text: LocalText): boolean => text.en.trim() !== "" || text.ar.trim() !== "";

/**
 * An amount as typed ("120", "120.5") in whole minor units, the way the API keeps money
 * (`minorUnits` is the store's, from the API). Null: nothing typed. Undefined: not an amount.
 */
export function toMinor(typed: string, minorUnits: number): number | null | undefined {
  const text = typed.trim().replace(",", ".");
  if (text === "") return null;
  const pattern = minorUnits > 0 ? new RegExp(`^\\d{1,9}(\\.\\d{1,${String(minorUnits)}})?$`) : /^\d{1,9}$/;
  if (!pattern.test(text)) return undefined;
  const [whole = "0", part = ""] = text.split(".");
  return Number(whole) * 10 ** minorUnits + Number(part.padEnd(minorUnits, "0") || "0");
}

/** An amount in minor units as a person would type it, for a form's field. */
export function fromMinor(amount: number | null, minorUnits: number): string {
  if (amount === null) return "";
  return minorUnits > 0 ? (amount / 10 ** minorUnits).toFixed(minorUnits) : String(amount);
}

/** An amount with its currency, in the page's language. */
export function formatMoney(amount: number, currency: string, minorUnits: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: minorUnits, maximumFractionDigits: minorUnits }).format(amount / 10 ** minorUnits);
}

/** A variant's combination in words ("Red / Large"), in its options' order. Empty for a product with no options. */
export function variantName(variant: Pick<ProductVariant, "values">, options: readonly ProductOption[], locale: Language): string {
  return options
    .flatMap((option) => {
      const chosen = variant.values.find((value) => value.optionId === option.id);
      const value = option.values.find((one) => one.id === chosen?.valueId);
      return value ? [localText(value.label, locale)] : [];
    })
    .join(" / ");
}

/** A list with one item moved one place earlier or later; the same list when it cannot move. */
export function moved<T>(list: readonly T[], at: number, by: -1 | 1): T[] {
  const to = at + by;
  if (at < 0 || at >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}
