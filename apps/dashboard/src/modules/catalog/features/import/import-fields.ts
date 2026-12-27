import type { ImportBody, Spec, StoreLanguage } from "../../shared/catalog.service";
import type { Sheet, TableColumn } from "./read-table";

/**
 * What a column can fill, which one is likely meant, and what is sent (commerce/catalog.md,
 * Importing products). The names are the API's (product-import-rules.ts); it checks the values.
 * A match is only a start: the person sees and changes each. Pure.
 */
const OPTIONS = [1, 2, 3] as const;
type OptionNumber = (typeof OPTIONS)[number];
export type BaseField =
  | "product" | "title_en" | "title_ar" | "description_en" | "description_ar" | "categories" | "slug"
  | "price" | "compare_price" | "sale_price" | "cost" | "stock" | "sku"
  | `option_${OptionNumber}` | `value_${OptionNumber}`;
export type FieldId = BaseField | `spec:${string}`;
export type GroupId = "main" | "price" | "options" | "more";
export interface FieldGroup {
  id: GroupId;
  fields: FieldId[];
}
/** Which column fills a field, and what an empty cell takes. */
export interface Match {
  column: number | null;
  fallback: string;
}
export type Matches = Partial<Record<FieldId, Match>>;
export const NO_MATCH: Match = { column: null, fallback: "" };

/** One value for every product makes no sense here (the API's IMPORT_COLUMN_ONLY). */
export const takesFallback = (field: FieldId): boolean => !["product", "slug", "sku"].includes(field);
export const specIdOf = (field: FieldId): string | null => (field.startsWith("spec:") ? field.slice("spec:".length) : null);
/** "option_2" as its kind and number. */
export const optionOf = (field: string): { kind: "option" | "value"; n: OptionNumber } | null => {
  const [, kind, n] = /^(option|value)_([123])$/.exec(field) ?? [];
  return kind ? { kind: kind as "option" | "value", n: Number(n) as OptionNumber } : null;
};
export const isFilled = (match: Match | undefined): boolean => match !== undefined && (match.column !== null || match.fallback.trim() !== "");

export function groupsFor(languages: readonly StoreLanguage[], specs: ReadonlyArray<Pick<Spec, "id">>): FieldGroup[] {
  return [
    { id: "main", fields: [...languages.map((language): FieldId => `title_${language}`), ...languages.map((language): FieldId => `description_${language}`), "categories"] },
    { id: "price", fields: ["price", "sale_price", "compare_price", "cost", "stock", "sku"] },
    { id: "options", fields: ["product", ...OPTIONS.flatMap((n): FieldId[] => [`option_${n}`, `value_${n}`])] },
    { id: "more", fields: ["slug", ...specs.map((spec): FieldId => `spec:${spec.id}`)] },
  ];
}

const plain = (name: string): string =>
  name.normalize("NFKC").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]/gu, "");

/** What each field's column is called in the files merchants have: ours, other shops' exports, and by hand. The likelier first. */
const NAMES: Partial<Record<BaseField, string[]>> = {
  product: ["product_id", "Handle", "Product code", "كود المنتج"],
  title_en: ["title_en", "name_en", "English name", "Name in English", "الاسم بالإنجليزي", "الاسم الإنجليزي"],
  title_ar: ["title_ar", "name_ar", "Arabic name", "Name in Arabic", "الاسم بالعربي", "الاسم العربي"],
  description_en: ["description_en", "English description", "Description in English", "الوصف بالإنجليزي"],
  description_ar: ["description_ar", "Arabic description", "Description in Arabic", "الوصف بالعربي"],
  categories: ["categories", "category", "Type", "Product type", "Product category", "Collection", "الفئة", "الفئات", "القسم", "الأقسام", "التصنيف", "النوع"],
  price: ["price", "Regular price", "Variant price", "Unit price", "Selling price", "السعر", "سعر البيع", "سعر المنتج", "سعر", "الثمن"],
  sale_price: ["sale_price", "Discounted price", "Offer price", "السعر بعد الخصم", "سعر العرض", "سعر الخصم"],
  compare_price: ["Variant Compare At Price", "Compare at price", "Old price", "Price before discount", "السعر قبل الخصم", "السعر القديم"],
  cost: ["cost", "Cost per item", "Variant cost", "Cost price", "Purchase price", "التكلفة", "سعر الشراء", "سعر التكلفة"],
  stock: ["stock", "quantity", "qty", "inventory", "Variant Inventory Qty", "Stock quantity", "المخزون", "الكمية", "العدد"],
  sku: ["sku", "Variant SKU", "Item code", "Barcode", "كود", "الكود", "الباركود"],
  option_1: ["option_1", "Option1 Name", "Option name 1"],
  value_1: ["value_1", "Option1 Value", "Option value 1"],
  option_2: ["option_2", "Option2 Name", "Option name 2"],
  value_2: ["value_2", "Option2 Value", "Option value 2"],
  option_3: ["option_3", "Option3 Name", "Option name 3"],
  value_3: ["value_3", "Option3 Value", "Option value 3"],
};
/** Named with no language: which one is told by what is in the column. */
const TITLES = ["title", "name", "Product name", "Product title", "Product", "Item", "Item name", "الاسم", "اسم المنتج", "المنتج", "الصنف", "اسم الصنف"];
const DESCRIPTIONS = ["description", "Body (HTML)", "Product description", "Short description", "Details", "الوصف", "وصف المنتج", "وصف", "التفاصيل"];
/** Another shop's "handle" says both which rows are one product and where it was, so its column is used twice. */
const ADDRESSES = ["address", "slug", "Handle"];
/** A column that is itself a choice a buyer makes: its name is the option's. */
const CHOICES = ["size", "sizes", "color", "colour", "المقاس", "المقاسات", "مقاس", "الحجم", "اللون", "لون", "الألوان"].map(plain);

const arabic = (text: string): boolean => /\p{Script=Arabic}/u.test(text);

export function suggest(columns: readonly TableColumn[], languages: readonly StoreLanguage[], specs: ReadonlyArray<Pick<Spec, "id" | "name">>): Matches {
  const names = columns.map((column) => plain(column.name));
  const matches: Matches = {};
  const used = new Set<number>();
  const find = (wanted: readonly string[]): number => {
    for (const name of wanted) {
      const at = names.findIndex((each, column) => each === plain(name) && !used.has(column));
      if (at >= 0) return at;
    }
    return -1;
  };
  const take = (field: FieldId, at: number) => {
    if (at < 0) return;
    used.add(at);
    matches[field] = { column: at, fallback: "" };
  };

  for (const [field, wanted] of Object.entries(NAMES) as Array<[BaseField, string[]]>) {
    const language = /_(en|ar)$/.exec(field)?.[1] as StoreLanguage | undefined;
    if (!language || languages.includes(language)) take(field, find(wanted));
  }
  for (const [kind, wanted] of [["title", TITLES], ["description", DESCRIPTIONS]] as const) {
    const at = find(wanted);
    if (at < 0) continue;
    const written: StoreLanguage = arabic(columns[at]!.sample) ? "ar" : "en";
    const field: FieldId = `${kind}_${languages.includes(written) ? written : languages[0]!}`;
    if (!matches[field]) take(field, at);
  }
  const free = OPTIONS.filter((n) => !matches[`value_${n}`]);
  names.forEach((name, at) => {
    const n = !used.has(at) && CHOICES.includes(name) ? free.shift() : undefined;
    if (n === undefined) return;
    take(`value_${n}`, at);
    matches[`option_${n}`] ??= { column: null, fallback: columns[at]!.name };
  });
  for (const spec of specs) take(`spec:${spec.id}`, find([spec.name.en, spec.name.ar].filter(Boolean).flatMap((name) => [name, `spec: ${name}`])));
  const address = names.findIndex((name) => ADDRESSES.some((wanted) => plain(wanted) === name));
  if (address >= 0) matches.slug = { column: address, fallback: "" };
  return matches;
}

/** A field given another column. An option with no name yet takes its values' column's. */
export function withColumn(matches: Matches, field: FieldId, column: number | null, columns: readonly TableColumn[]): Matches {
  const next: Matches = { ...matches, [field]: { ...(matches[field] ?? NO_MATCH), column } };
  const option = optionOf(field);
  if (option?.kind === "value" && column !== null && !isFilled(next[`option_${option.n}`])) next[`option_${option.n}`] = { column: null, fallback: columns[column]!.name };
  return next;
}

/** A name for each product is the one thing a file must have. */
export const hasTitle = (matches: Matches): boolean => [matches.title_en, matches.title_ar].some((match) => match !== undefined && match.column !== null);

/** What is sent: only the cells a field reads, and an option's name only with its values. */
export function bodyOf(sheet: Sheet, matches: Matches, shown: ReadonlySet<FieldId>): ImportBody {
  const fields = (Object.entries(matches) as Array<[FieldId, Match]>).filter(([field, match]) => {
    const option = optionOf(field);
    return shown.has(field) && isFilled(match) && (option?.kind !== "option" || isFilled(matches[`value_${option.n}`]));
  });
  const columns = [...new Set(fields.flatMap(([, match]) => match.column ?? []))];
  return {
    fields: fields.map(([field, match]) => ({
      field,
      ...(match.column === null ? {} : { column: columns.indexOf(match.column) }),
      ...(match.fallback.trim() && takesFallback(field) ? { default: match.fallback.trim() } : {}),
    })),
    rows: sheet.rows.map((row) => ({ line: row.line, cells: columns.map((column) => row.cells[column] ?? "") })),
  };
}
