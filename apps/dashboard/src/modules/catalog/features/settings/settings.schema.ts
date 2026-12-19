/**
 * The catalog settings page's forms: the store's currency and stock rule, a category, a spec.
 * They mirror the API's bounds in `core/commerce/domain/catalog-rules.ts` (named beside each);
 * the API checks again. Pure.
 */
import { z } from "zod";
import { bothTexts, isWritten } from "../../shared/catalog-rules";
import type { Catalog, CatalogBody, Category, Spec, SpecBody, SpecType } from "../../shared/catalog.service";

const text = (max: number) => z.string().trim().max(max, { error: "validation.tooLong" });
const named = (max: number) => z.object({ en: text(max), ar: text(max) }).refine(isWritten, { path: ["root"], error: "validation.required" });

// ---- The store: an ISO 4217 code, a low-stock number up to STOCK_MAX 1,000,000 ----

export const catalogSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/, { error: "validation.required" }),
  lowStock: z.string().trim().refine((typed) => typed === "" || (/^\d{1,7}$/.test(typed) && Number(typed) <= 1_000_000), { error: "catalog.variant.notACount" }),
  textInAll: z.boolean(),
});
export type CatalogValues = z.infer<typeof catalogSchema>;

/** A store with no currency yet opens with the one its country suggests. */
export const catalogValues = (catalog: Catalog): CatalogValues => ({ currency: catalog.currency ?? catalog.suggestedCurrency, lowStock: catalog.lowStock === null ? "" : String(catalog.lowStock), textInAll: catalog.textInAll });

/** The currency is sent only while it can still be chosen: once a product has a price it is fixed. */
export const toCatalogBody = (values: CatalogValues, catalog: Catalog): CatalogBody => ({ ...(catalog.currencyOpen ? { currency: values.currency } : {}), lowStock: values.lowStock === "" ? null : Number(values.lowStock), textInAll: values.textInAll });

/** Every currency the browser knows, as the Select offers them: the code and its name in the page's language. */
export function currencyChoices(locale: string): Array<{ code: string; name: string }> {
  const names = new Intl.DisplayNames(locale, { type: "currency" });
  return Intl.supportedValuesOf("currency").map((code) => ({ code, name: names.of(code) ?? code }));
}

// ---- A category: CATEGORY_NAME_MAX 60 ----

export const categorySchema = z.object({ name: named(60) });
export type CategoryValues = z.infer<typeof categorySchema>;
export const categoryValues = (category?: Category): CategoryValues => ({ name: bothTexts(category?.name) });

// ---- A spec: SPEC_NAME_MAX 60, MAX_CHOICES 50, VALUE_LABEL_MAX 40; only a choice has choices and can be narrowed by ----

export const SPEC_TYPES = ["text", "number", "choice"] as const satisfies readonly SpecType[];
export const MAX_CHOICES = 50;

export const specSchema = z
  .object({
    name: named(60),
    type: z.enum(SPEC_TYPES),
    choices: z.array(z.object({ id: z.string().optional(), label: named(40) })).max(MAX_CHOICES, { error: "catalog.spec.choices.tooMany" }),
    filterable: z.boolean(),
  })
  .refine((values) => values.type !== "choice" || values.choices.length > 0, { path: ["choices"], error: "catalog.spec.choices.empty" });
export type SpecValues = z.infer<typeof specSchema>;

export const specValues = (spec?: Spec): SpecValues =>
  spec ? { name: bothTexts(spec.name), type: spec.type, choices: spec.choices.map((choice) => ({ id: choice.id, label: bothTexts(choice.label) })), filterable: spec.filterable } : { name: bothTexts(), type: "text", choices: [], filterable: false };

/** A spec keeps its type for good, so it is sent only for a new one; choices and the mark go only with a choice. */
export function toSpecBody(values: SpecValues, existing: boolean): SpecBody {
  const choice = values.type === "choice";
  return { name: values.name, ...(existing ? {} : { type: values.type }), ...(choice ? { choices: values.choices, filterable: values.filterable } : {}) };
}
