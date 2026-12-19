/**
 * The product page's forms: their rules, what each opens with and what each sends. They mirror
 * the API's bounds in `core/commerce/domain/catalog-rules.ts` (named beside each); the API checks
 * again and alone knows what is taken, in stock or on the store. Pure.
 */
import { isEmptyRichText, readRichText, type RichText, type RichTextRule, richTextOf } from "@orvistra/templates";
import { z } from "zod";
import { bothTexts, fromMinor, isWritten, moved, toMinor } from "../../shared/catalog-rules";
import type { BuyerField, BuyerFieldInput, LocalText, OptionsBody, Product, ProductBody, ProductOption, ProductSection, ProductVariant, SectionInput, Spec, SpecValue, SpecValueInput, VariantBody } from "../../shared/catalog.service";

const text = (max: number) => z.string().trim().max(max, { error: "validation.tooLong" });
const texts = (max: number) => z.object({ en: text(max), ar: text(max) });

// ---- Details: TITLE_MAX 120, DESCRIPTION_MAX 2000, SLUG_MAX 80 and the slug's shape ----

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const detailsSchema = z
  .object({
    title: texts(120),
    description: texts(2000),
    slug: z.string().trim().min(1, { error: "validation.required" }).max(80, { error: "validation.tooLong" }).regex(SLUG, { error: "catalog.problem.slug.invalid" }),
    featured: z.boolean(),
  })
  .refine((values) => isWritten(values.title), { path: ["title", "root"], error: "catalog.problem.title.required" });
export type DetailsValues = z.infer<typeof detailsSchema>;

export const detailsValues = (product: Product): DetailsValues => ({ title: bothTexts(product.title), description: bothTexts(product.description), slug: product.slug, featured: product.featured });
export const toDetailsBody = (values: DetailsValues): ProductBody => ({ title: values.title, description: values.description, slug: values.slug, featured: values.featured });

// ---- A picture's words: ALT_MAX 160 ----

export const altSchema = texts(160);
export type AltValues = z.infer<typeof altSchema>;

// ---- A variant: MONEY_MAX 1,000,000,000 minor units, STOCK_MAX 1,000,000, SKU_MAX 64, sale under price ----

const MONEY_MAX = 1_000_000_000;
const STOCK_MAX = 1_000_000;

export const variantSchema = (minorUnits: number) => {
  const money = z.string().refine((typed) => {
    const amount = toMinor(typed, minorUnits);
    return amount !== undefined && (amount === null || amount <= MONEY_MAX);
  }, { error: "catalog.variant.notAnAmount" });
  return z
    .object({
      price: money,
      salePrice: money,
      cost: money,
      stock: z.string().trim().refine((typed) => typed === "" || (/^\d{1,7}$/.test(typed) && Number(typed) <= STOCK_MAX), { error: "catalog.variant.notACount" }),
      sku: z.string().trim().max(64, { error: "validation.tooLong" }),
      /** One of the product's pictures, by its file's id; "" for none of its own. */
      pictureFileId: z.string(),
    })
    .refine((values) => {
      const price = toMinor(values.price, minorUnits);
      const sale = toMinor(values.salePrice, minorUnits);
      return typeof sale !== "number" || (typeof price === "number" && sale < price);
    }, { path: ["salePrice"], error: "catalog.problem.salePrice.under_price" });
};
export type VariantValues = z.infer<ReturnType<typeof variantSchema>>;

export const variantValues = (variant: ProductVariant, minorUnits: number): VariantValues => ({
  price: fromMinor(variant.price, minorUnits),
  salePrice: fromMinor(variant.salePrice, minorUnits),
  cost: fromMinor(variant.cost, minorUnits),
  stock: variant.stock === null ? "" : String(variant.stock),
  sku: variant.sku ?? "",
  pictureFileId: variant.pictureFileId ?? "",
});

/** What the form sends. A stock number cannot be cleared, only given: left empty, it is not sent. */
export function toVariantBody(values: VariantValues, minorUnits: number): VariantBody {
  const amount = (typed: string) => toMinor(typed, minorUnits) ?? null;
  return { price: amount(values.price), salePrice: amount(values.salePrice), cost: amount(values.cost), sku: values.sku || null, pictureFileId: values.pictureFileId || null, ...(values.stock === "" ? {} : { stock: Number(values.stock) }) };
}

// ---- Options: MAX_OPTIONS 3, MAX_VALUES 50, OPTION_NAME_MAX 40, VALUE_LABEL_MAX 40 ----

export const MAX_OPTIONS = 3;
export const MAX_VALUES = 50;

export const optionSchema = z.object({
  name: texts(40).refine(isWritten, { path: ["root"], error: "validation.required" }),
  values: z
    .array(z.object({ id: z.string().optional(), label: texts(40).refine(isWritten, { path: ["root"], error: "validation.required" }) }))
    .min(1, { error: "catalog.problem.values.empty" })
    .max(MAX_VALUES, { error: "catalog.problem.values.too_many" }),
});
export type OptionValues = z.infer<typeof optionSchema>;

export const optionValues = (option?: ProductOption): OptionValues =>
  option ? { name: bothTexts(option.name), values: option.values.map((value) => ({ id: value.id, label: bothTexts(value.label) })) } : { name: bothTexts(), values: [{ label: bothTexts() }] };

const kept = (option: ProductOption) => ({ id: option.id, name: option.name, values: option.values.map((value) => ({ id: value.id, label: value.label })) });

/** The product's whole set of options with one changed (`at` is its place), added (`at` past the end) or removed (`edited` null). */
export function toOptionsBody(options: readonly ProductOption[], at: number, edited: OptionValues | null, allCombinations: boolean): OptionsBody {
  const current = options.map(kept);
  const one = edited && { ...(options[at] ? { id: options[at].id } : {}), name: edited.name, values: edited.values };
  const next = one ? (at < current.length ? current.map((option, index) => (index === at ? one : option)) : [...current, one]) : current.filter((_, index) => index !== at);
  return { options: next, allCombinations };
}

// ---- Buyer fields: MAX_BUYER_FIELDS 5, BUYER_LABEL_MAX 80, BUYER_ANSWER_MAX 500 ----

export const MAX_BUYER_FIELDS = 5;

export const buyerFieldSchema = z.object({
  label: texts(80).refine(isWritten, { path: ["root"], error: "validation.required" }),
  required: z.boolean(),
  maxLength: z.string().trim().refine((typed) => /^\d{1,3}$/.test(typed) && Number(typed) >= 1 && Number(typed) <= 500, { error: "catalog.buyer.maxLength.invalid" }),
});
export type BuyerFieldValues = z.infer<typeof buyerFieldSchema>;

/** A new field opens with the API's own default for the longest answer (`BUYER_ANSWER_DEFAULT`). */
export const buyerFieldValues = (field?: BuyerField): BuyerFieldValues => (field ? { label: bothTexts(field.label), required: field.required, maxLength: String(field.maxLength) } : { label: bothTexts(), required: false, maxLength: "120" });

const keptField = (field: BuyerField): BuyerFieldInput => ({ id: field.id, label: field.label, required: field.required, maxLength: field.maxLength });

/** The product's whole list of buyer fields with one changed, added (`at` past the end) or removed (`edited` null). */
export function toBuyerFields(fields: readonly BuyerField[], at: number, edited: BuyerFieldValues | null): BuyerFieldInput[] {
  const current = fields.map(keptField);
  const one = edited && { ...(fields[at] ? { id: fields[at].id } : {}), label: edited.label, required: edited.required, maxLength: Number(edited.maxLength) };
  return one ? (at < current.length ? current.map((field, index) => (index === at ? one : field)) : [...current, one]) : current.filter((_, index) => index !== at);
}

// ---- Spec values: SPEC_TEXT_MAX 200 ----

/** One entry per spec of the store, by its id: a text in both languages, a number as typed, or a choice's id ("" for none). */
export type SpecFormValues = Record<string, { text: LocalText; number: string; choiceId: string }>;

export const SPEC_TEXT_MAX = 200;
const NUMBER = /^-?\d{1,12}([.,]\d{1,6})?$/;

export function specFormValues(specs: readonly Spec[], values: readonly SpecValue[]): SpecFormValues {
  const stated = new Map(values.map((value) => [value.specId, value]));
  return Object.fromEntries(specs.map((spec) => [spec.id, { text: bothTexts(stated.get(spec.id)?.text), number: stated.get(spec.id)?.number?.toString() ?? "", choiceId: stated.get(spec.id)?.choiceId ?? "" }]));
}

/** The ids of the specs whose value cannot be sent as typed: a number that is not one, or a text too long. */
export function specProblems(specs: readonly Spec[], values: SpecFormValues): string[] {
  return specs.flatMap((spec) => {
    const value = values[spec.id];
    if (!value) return [];
    if (spec.type === "number") return value.number.trim() === "" || NUMBER.test(value.number.trim()) ? [] : [spec.id];
    if (spec.type === "text") return value.text.en.trim().length > SPEC_TEXT_MAX || value.text.ar.trim().length > SPEC_TEXT_MAX ? [spec.id] : [];
    return [];
  });
}

/** What the product states, as the API takes it: a spec left empty is not sent. */
export function toSpecValues(specs: readonly Spec[], values: SpecFormValues): SpecValueInput[] {
  return specs.flatMap((spec): SpecValueInput[] => {
    const value = values[spec.id];
    if (!value) return [];
    if (spec.type === "text") return isWritten(value.text) ? [{ specId: spec.id, text: value.text }] : [];
    if (spec.type === "number") return value.number.trim() === "" ? [] : [{ specId: spec.id, number: Number(value.number.trim().replace(",", ".")) }];
    return value.choiceId ? [{ specId: spec.id, choiceId: value.choiceId }] : [];
  });
}

// ---- Formatted sections: MAX_SECTIONS 10, SECTION_TITLE_MAX 80; a document is what `readRichText` takes ----

export const MAX_SECTIONS = 10;

/** A section as its form holds it: a title and a document per language (null where nothing is written). */
export interface SectionValues {
  title: LocalText;
  content: { en: RichText | null; ar: RichText | null };
}

export const sectionTitleSchema = texts(80);

/** A stored document as the editor takes it: read by the one reader, so an old or broken one opens empty. */
const documentOf = (stored: unknown): RichText | null => richTextOf(stored);

export const sectionValues = (section?: ProductSection): SectionValues => (section ? { title: bothTexts(section.title), content: { en: documentOf(section.content.en), ar: documentOf(section.content.ar) } } : { title: bothTexts(), content: { en: null, ar: null } });

/** Why a section cannot be sent as it is: nothing written in any language, or a document the format refuses. Null when it can. */
export function sectionProblem(values: SectionValues): "empty" | RichTextRule | null {
  let written = false;
  for (const language of ["en", "ar"] as const) {
    const doc = values.content[language];
    if (!doc) continue;
    const read = readRichText(doc);
    if ("rule" in read) return read.rule;
    if (!isEmptyRichText(read.doc)) written = true;
  }
  return written ? null : "empty";
}

/** The document without the empty lines at its end: the editor keeps one there to type into, and a page would draw them as a gap. */
function withoutTrailingGaps(doc: RichText): RichText {
  const content = [...doc.content];
  while (content.length > 0) {
    const last = content.at(-1)!;
    if (last.type !== "paragraph" || (last.content ?? []).length > 0) break;
    content.pop();
  }
  return { type: "doc", content };
}

/** A document as it is sent: null where nothing a shopper would see is written. */
const sent = (doc: RichText | null): NonNullable<SectionInput["content"]>["en"] => {
  if (!doc) return null;
  const read = readRichText(doc);
  return "doc" in read && !isEmptyRichText(read.doc) ? (withoutTrailingGaps(read.doc) as unknown as Record<string, never>) : null;
};

/** A section that is not being changed: its id and title, and no document, so each language keeps what it has. */
const keptSection = (section: ProductSection): SectionInput => ({ id: section.id, title: section.title, content: {} });

/** The product's whole list of sections with one changed, added (`at` past the end) or removed (`edited` null). */
export function toSections(sections: readonly ProductSection[], at: number, edited: SectionValues | null): SectionInput[] {
  const current = sections.map(keptSection);
  const one: SectionInput | null = edited && { ...(sections[at] ? { id: sections[at].id } : {}), title: { en: edited.title.en.trim(), ar: edited.title.ar.trim() }, content: { en: sent(edited.content.en), ar: sent(edited.content.ar) } };
  return one ? (at < current.length ? current.map((section, index) => (index === at ? one : section)) : [...current, one]) : current.filter((_, index) => index !== at);
}

/** The whole list in a new order, each section kept as it is. */
export const toMovedSections = (sections: readonly ProductSection[], at: number, by: -1 | 1): SectionInput[] => moved(sections, at, by).map(keptSection);
