import { CATEGORY_NAME_MAX, type CatalogLanguage, DESCRIPTION_MAX, inLanguage, isWritten, type LocalText, MAX_CATEGORIES, MAX_OPTIONS, MAX_VALUES, MAX_VARIANTS, MONEY_MAX, OPTION_NAME_MAX, SKU_MAX, SPEC_TEXT_MAX, STOCK_MAX, STORE_MINOR_UNITS, tidy, TITLE_MAX, VALUE_LABEL_MAX } from "./catalog-rules";
import { missingOf, type StoreCatalogFacts } from "./product-rules";
import type { SpecNow, StoredSpecs } from "./spec-rules";

/**
 * Products read from the rows of a merchant's own file (docs/features/commerce/catalog.md,
 * Importing products). The person says which column fills each field and what an empty cell takes;
 * here the rows become products. A value that cannot mean one thing is a problem, never a guess,
 * and a product with a problem is left out whole. Pure.
 */
const OPTION_NUMBERS = Array.from({ length: MAX_OPTIONS }, (_, at) => at + 1);
const nameOf = (n: number): string => `option_${String(n)}`;
const valueOf = (n: number): string => `value_${String(n)}`;
export const SPEC_FIELD = "spec:";

/** What a file can fill, besides the store's specs (`spec:<id>`). `product` tells which rows are one product. */
export const IMPORT_FIELDS = [
  "product", "title_en", "title_ar", "description_en", "description_ar", "categories", "slug",
  "price", "compare_price", "sale_price", "cost", "stock", "sku",
  ...OPTION_NUMBERS.flatMap((n) => [nameOf(n), valueOf(n)]),
];
/** One value for every product would make no sense: these come from a column only. */
export const IMPORT_COLUMN_ONLY: readonly string[] = ["product", "slug", "sku"];
/** The fields a row's variant has; the rest are the product's, read from the first of its rows that says them. */
const VARIANT_FIELDS = ["price", "compare_price", "sale_price", "cost", "stock", "sku", ...OPTION_NUMBERS.map(valueOf)];

export const IMPORT_RULES = ["required", "too_long", "too_many", "too_big", "not_a_number", "negative", "decimals", "currency", "under_price", "with_sale_price", "not_a_choice", "no_options", "repeated", "taken"] as const;
export type ImportRule = (typeof IMPORT_RULES)[number];

export const IMPORT_MAX_ROWS = 5000;
export const IMPORT_CELL_MAX = 20_000;
/** A batch is small enough that the person sees the import move; one large product is a batch alone. */
export const IMPORT_BATCH_PRODUCTS = 25;
export const IMPORT_BATCH_ROWS = 150;

export interface ImportField {
  field: string;
  /** Which cell of a row fills it. */
  column?: number;
  /** What an empty cell takes, or every row where no column is chosen. */
  default?: string;
}
export interface ImportRow {
  /** Its line in the person's file, to name it by. */
  line: number;
  cells: readonly string[];
}
export interface ImportFacts extends StoreCatalogFacts {
  defaultLanguage: CatalogLanguage;
  categories: ReadonlyArray<{ id: string; name: LocalText }>;
  specs: readonly SpecNow[];
}
export interface ImportProblem {
  /** 0: the default the person typed, not a row. */
  line: number;
  field: string;
  rule: ImportRule;
  value: string;
}
export interface ImportVariant {
  line: number;
  sku: string | null;
  price: number | null;
  salePrice: number | null;
  cost: number | null;
  stock: number | null;
  /** The place of its value in each option, in the options' order. */
  values: number[];
}
export interface ImportProduct {
  lines: number[];
  /** What it is known by, the same each time a file with it is imported. */
  identity: string;
  title: LocalText;
  description: LocalText;
  /** What its address is made from. */
  slug: string;
  /** Ids of categories the store has, and names of ones to make. */
  categoryIds: string[];
  newCategories: string[];
  options: Array<{ name: LocalText; values: LocalText[] }>;
  variants: ImportVariant[];
  specs: StoredSpecs;
  ready: boolean;
}

const same = (text: string): string => tidy(text).toLowerCase();
const MARKUP = /<\/?[a-z][^<>]*>/i;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The words of a description kept as HTML in another shop. Only ever shown as text. */
export function wordsOf(text: string): string {
  if (!MARKUP.test(text)) return text;
  let kept = text;
  for (const tag of ["style", "script"]) {
    // One pass, however many there are.
    const lower = kept.toLowerCase();
    const parts: string[] = [];
    let at = 0;
    for (;;) {
      const from = lower.indexOf(`<${tag}`, at);
      const to = from < 0 ? -1 : lower.indexOf(`</${tag}`, from);
      if (to < 0) break;
      parts.push(kept.slice(at, from));
      const end = lower.indexOf(">", to);
      at = end < 0 ? kept.length : end + 1;
    }
    kept = [...parts, kept.slice(at)].join(" ");
  }
  return kept
    .replace(/<li\b[^<>]*>/gi, " • ")
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (_, name: string) => ENTITIES[name.toLowerCase()] ?? "'");
}

/** A text in a column of no language goes under the one it is written in, when the store has it. */
export function inItsLanguage(text: string, { languages, defaultLanguage }: Pick<ImportFacts, "languages" | "defaultLanguage">): LocalText {
  const language: CatalogLanguage = /\p{Script=Arabic}/u.test(text) ? "ar" : /[a-z]/i.test(text) ? "en" : defaultLanguage;
  return { en: "", ar: "", [languages.includes(language) ? language : defaultLanguage]: tidy(text) };
}

const latinDigits = (text: string): string => text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0));
const thousands = (mark: "," | "."): RegExp => new RegExp(`^-?\\d{1,3}(?:\\${mark}\\d{3})+$`);

/**
 * A number as people write one, as plain decimal text: Arabic digits, a thousands mark, a comma
 * for the point. Null when it is not a number or could be two different ones.
 */
export function readNumber(text: string): string | null {
  const written = latinDigits(text).replace(/\s/g, "").replaceAll("٫", ".").replace(/[٬،]/g, ",");
  if (!/^-?\d[\d.,]*$/.test(written)) return null;
  const [comma, point] = [written.lastIndexOf(","), written.lastIndexOf(".")];
  if (comma < 0 && point < 0) return written;
  if (comma >= 0 && point >= 0) {
    const mark = comma > point ? "." : ",";
    const cut = Math.max(comma, point);
    const [whole, rest] = [written.slice(0, cut), written.slice(cut + 1)];
    return thousands(mark).test(whole) && /^\d+$/.test(rest) ? `${whole.replaceAll(mark, "")}.${rest}` : null;
  }
  const mark = comma >= 0 ? "," : ".";
  const parts = written.split(mark);
  if (parts.length > 2) return thousands(mark).test(written) ? parts.join("") : null;
  if (mark === "." || parts[1]!.length < 3) return /^\d+$/.test(parts[1]!) ? `${parts[0]!}.${parts[1]!}` : null;
  // "1,250" is a thousand; "0,250" and "1,2505" are not written by anyone who means one.
  return thousands(",").test(written) && !/^-?0/.test(written) ? parts.join("") : null;
}

const POUNDS = /egp|e£|£e|\bl\.?\s?e\b\.?|جنيه(?:\s*مصر[يى])?|ج\.?\s?م\.?/gi;
const OTHER_MONEY = /[$€£¥]|usd|eur|gbp|sar|aed|kwd|ريال|درهم|دينار|دولار|يورو/i;

/** An amount in whole minor units, or why it is not one. Never rounded. */
export function readMoney(text: string): { value: number } | { rule: ImportRule } {
  const bare = text.replace(POUNDS, " ").trim();
  const number = readNumber(bare);
  if (number === null) return { rule: OTHER_MONEY.test(bare) ? "currency" : "not_a_number" };
  if (number.startsWith("-")) return { rule: "negative" };
  const [whole, rest = ""] = number.split(".");
  if (rest.length > STORE_MINOR_UNITS) return { rule: "decimals" };
  const value = Number(whole) * 10 ** STORE_MINOR_UNITS + Number(rest.padEnd(STORE_MINOR_UNITS, "0") || 0);
  return value > MONEY_MAX ? { rule: "too_big" } : { value };
}

export function readStock(text: string): { value: number } | { rule: ImportRule } {
  const number = readNumber(text);
  if (number === null) return { rule: "not_a_number" };
  const value = Number(number);
  if (value < 0) return { rule: "negative" };
  if (!Number.isInteger(value)) return { rule: "decimals" };
  return value > STOCK_MAX ? { rule: "too_big" } : { value };
}

/** Which fields cannot be used as sent: unknown, sent twice, or a default where only a column makes sense. */
export function fieldProblems(fields: readonly ImportField[], specs: readonly SpecNow[]): Array<{ field: string; rule: string }> {
  const known = new Set([...IMPORT_FIELDS, ...specs.map((spec) => SPEC_FIELD + spec.id)]);
  const seen = new Set<string>();
  return fields.flatMap(({ field, default: filled }, at) => {
    const rule = !known.has(field) ? "unknown" : seen.has(field) ? "repeated" : filled && IMPORT_COLUMN_ONLY.includes(field) ? "column_only" : null;
    seen.add(field);
    return rule ? [{ field: `fields.${String(at)}`, rule }] : [];
  });
}

/** The rows as products, and what is wrong with the ones left out. */
export function readProducts(fields: readonly ImportField[], rows: readonly ImportRow[], facts: ImportFacts): { products: ImportProduct[]; leftOut: number; problems: ImportProblem[] } {
  const by = new Map(fields.map((field) => [field.field, field]));
  const cell = (row: ImportRow, field: string): string => {
    const column = by.get(field)?.column;
    const text = column === undefined ? "" : (row.cells[column] ?? "").trim();
    // A spreadsheet's (and our own export's) mark for "this is text, not a formula".
    return /^'[=+\-@]/.test(text) ? text.slice(1) : text;
  };
  const filled = (field: string): string => by.get(field)?.default?.trim() ?? "";
  const hasColumn = (field: string): boolean => by.get(field)?.column !== undefined;

  const written = (text: string): LocalText => inItsLanguage(text, facts);
  const categoryIds = new Map(facts.categories.flatMap((category) => [category.name.en, category.name.ar].filter(Boolean).map((name) => [same(name), category.id] as const)));
  const newNames = new Set<string>();
  const skus = new Set<string>();
  const identities = new Set<string>();
  const problems = new Map<string, ImportProblem>();
  const products: ImportProduct[] = [];
  let leftOut = 0;

  for (const group of groupsOf(rows, cell, hasColumn)) {
    const mine: ImportProblem[] = [];
    const problem = (line: number, field: string, rule: ImportRule, value = "") => mine.push({ line, field, rule, value: value.slice(0, 80) });
    /** A field of the product: the first of its rows that says it, else the default. */
    const first = (field: string): { text: string; line: number } => {
      const row = group.find((each) => cell(each, field) !== "");
      return row ? { text: cell(row, field), line: row.line } : { text: filled(field), line: 0 };
    };
    const bounded = (field: string, max: number, read: (text: string) => string = tidy): string => {
      const { text, line } = first(field);
      const value = read(text);
      if (value.length > max) problem(line, field, "too_long", value);
      return value;
    };

    const start = group[0]!.line;
    const title = { en: bounded("title_en", TITLE_MAX), ar: bounded("title_ar", TITLE_MAX) };
    if (!isWritten(title)) problem(start, hasColumn("title_ar") && !hasColumn("title_en") ? "title_ar" : "title_en", "required");
    const words = (text: string) => tidy(wordsOf(text));
    const description = { en: bounded("description_en", DESCRIPTION_MAX, words), ar: bounded("description_ar", DESCRIPTION_MAX, words) };

    const asked = first("categories");
    // A cell that is itself a category's name is that one, whatever marks are in it.
    const names = categoryIds.has(same(asked.text)) ? [asked.text] : asked.text.split(/[|;,،\n]/).map(tidy).filter(Boolean);
    const wanted = new Map(names.map((name) => [same(name), tidy(name)]));
    const ids: string[] = [];
    const added: string[] = [];
    for (const [key, name] of wanted) {
      const id = categoryIds.get(key);
      if (id) ids.push(id);
      else if (name.length > CATEGORY_NAME_MAX) problem(asked.line, "categories", "too_long", name);
      else if (!newNames.has(key) && facts.categories.length + newNames.size + added.length >= MAX_CATEGORIES) problem(asked.line, "categories", "too_many", name);
      else added.push(name);
    }

    const specs: StoredSpecs = {};
    for (const spec of facts.specs) {
      const field = SPEC_FIELD + spec.id;
      const { text, line } = first(field);
      if (text === "") continue;
      if (spec.type === "text") {
        if (tidy(text).length > SPEC_TEXT_MAX) problem(line, field, "too_long", text);
        else specs[spec.id] = written(text);
      } else if (spec.type === "number") {
        const number = readNumber(text);
        if (number === null) problem(line, field, "not_a_number", text);
        else if (Math.abs(Number(number)) > 1e12) problem(line, field, "too_big", text);
        else specs[spec.id] = Number(number);
      } else {
        const choice = spec.choices.find((each) => [each.label.en, each.label.ar].some((label) => label !== "" && same(label) === same(text)));
        if (choice) specs[spec.id] = choice.id;
        else problem(line, field, "not_a_choice", text);
      }
    }

    // A row that says nothing of a variant (a parent's line, one more picture) is not one.
    const own = group.filter((row) => VARIANT_FIELDS.some((field) => cell(row, field) !== ""));
    const variantRows = own.length > 0 ? own : [group[0]!];
    const value = (row: ImportRow, n: number): string => tidy(cell(row, valueOf(n)) || filled(valueOf(n)));
    const used = OPTION_NUMBERS.filter((n) => {
      const values = variantRows.map((row) => value(row, n)).filter(Boolean);
      // How another shop's file says "no options".
      return values.length > 0 && !(same(first(nameOf(n)).text) === "title" && values.every((each) => same(each) === "default title"));
    });
    const options = used.map((n) => {
      const name = first(nameOf(n));
      if (tidy(name.text) === "") problem(start, nameOf(n), "required");
      else if (tidy(name.text).length > OPTION_NAME_MAX) problem(name.line, nameOf(n), "too_long", name.text);
      const labels = new Map<string, string>();
      for (const row of variantRows) {
        const label = value(row, n);
        if (label === "") problem(row.line, valueOf(n), "required");
        else if (label.length > VALUE_LABEL_MAX) problem(row.line, valueOf(n), "too_long", label);
        else if (!labels.has(same(label))) labels.set(same(label), label);
      }
      if (labels.size > MAX_VALUES) problem(start, valueOf(n), "too_many", String(labels.size));
      return { n, name: written(name.text), keys: [...labels.keys()], values: [...labels.values()].map(written) };
    });
    if (options.length === 0 && variantRows.length > 1) problem(variantRows[1]!.line, "product", "no_options", inLanguage(title, facts.defaultLanguage));
    if (variantRows.length > MAX_VARIANTS) problem(start, "product", "too_many", String(variantRows.length));

    const combinations = new Set<string>();
    const variants = variantRows.map((row): ImportVariant => {
      const read = (field: string, reader: (text: string) => { value: number } | { rule: ImportRule }): number | null => {
        const typed = cell(row, field);
        const text = typed || filled(field);
        if (text === "") return null;
        const answer = reader(text);
        if ("value" in answer) return answer.value;
        problem(typed ? row.line : 0, field, answer.rule, text);
        return null;
      };
      let price = read("price", readMoney);
      let salePrice = read("sale_price", readMoney);
      // Another shop's way to say a discount: the price is what is paid, beside the old, higher one.
      const compared = read("compare_price", readMoney);
      if (compared !== null && price !== null && compared > price) {
        if (salePrice !== null) problem(row.line, "compare_price", "with_sale_price");
        else [price, salePrice] = [compared, price];
      }
      if (salePrice !== null && price === null) problem(row.line, "price", "required");
      if (salePrice !== null && price !== null && salePrice >= price) problem(row.line, "sale_price", "under_price", cell(row, "sale_price") || filled("sale_price"));
      const sku = tidy(cell(row, "sku"));
      if (sku.length > SKU_MAX) problem(row.line, "sku", "too_long", sku);
      if (sku && skus.has(sku)) problem(row.line, "sku", "repeated", sku);
      if (sku) skus.add(sku);
      const values = options.map((option) => option.keys.indexOf(same(value(row, option.n))));
      if (options.length > 0 && !values.includes(-1)) {
        if (combinations.has(values.join())) problem(row.line, valueOf(options[0]!.n), "repeated", options.map((option) => value(row, option.n)).join(" / "));
        combinations.add(values.join());
      }
      return { line: row.line, sku: sku || null, price, salePrice, cost: read("cost", readMoney), stock: read("stock", readStock), values };
    });

    const key = first("product").text;
    const identity = key ? `key:${same(key)}` : `title:${same(title.en)}|${same(title.ar)}|${variants[0]!.sku ?? ""}`;
    // The same name twice with nothing to tell them apart: one product written twice, or two nobody could tell apart.
    if (isWritten(title) && identities.has(identity)) problem(start, "product", "repeated", inLanguage(title, facts.defaultLanguage));
    identities.add(identity);

    if (mine.length > 0) {
      leftOut += 1;
      // A bad default is one thing to fix, not one per row.
      for (const each of mine) problems.set(`${String(each.line)}:${each.field}:${each.rule}:${each.line === 0 ? "" : each.value}`, each);
      continue;
    }
    for (const name of added) newNames.add(same(name));
    products.push({
      lines: group.map((row) => row.line),
      identity,
      title,
      description,
      slug: first("slug").text,
      categoryIds: [...new Set(ids)],
      newCategories: added,
      options: options.map((option) => ({ name: option.name, values: option.values })),
      variants,
      specs,
      ready: missingOf({ title, variants }, facts).length === 0,
    });
  }
  return { products, leftOut, problems: [...problems.values()].sort((a, b) => a.line - b.line) };
}

/**
 * Which rows are one product: those with the same value in the column the person chose for it;
 * with none chosen but options in the file, those with the same name; otherwise each row is one.
 * A row that names no product continues the one above it (cells merged in a spreadsheet).
 */
function groupsOf(rows: readonly ImportRow[], cell: (row: ImportRow, field: string) => string, hasColumn: (field: string) => boolean): ImportRow[][] {
  const some = rows.filter((row) => row.cells.some((text) => text.trim() !== ""));
  const keyed = hasColumn("product");
  if (!keyed && !OPTION_NUMBERS.some((n) => hasColumn(valueOf(n)))) return some.map((row) => [row]);
  const groups: ImportRow[][] = [];
  const byKey = new Map<string, ImportRow[]>();
  let above: ImportRow[] | null = null;
  for (const row of some) {
    const title = same(cell(row, "title_en")) || same(cell(row, "title_ar"));
    const key = keyed ? same(cell(row, "product")) : title;
    let group: ImportRow[] | null | undefined = key ? byKey.get(key) : title ? null : above;
    if (!group) {
      group = [];
      groups.push(group);
      if (key) byKey.set(key, group);
    }
    group.push(row);
    above = group;
  }
  return groups;
}

/** The products in the parts they are sent in, in the file's order; a product's rows are never split. */
export function batchesOf<T extends { lines: readonly number[] }>(products: readonly T[]): T[][] {
  const batches: T[][] = [];
  let rows = 0;
  for (const product of products) {
    const last = batches[batches.length - 1];
    if (last && last.length < IMPORT_BATCH_PRODUCTS && rows + product.lines.length <= IMPORT_BATCH_ROWS) {
      last.push(product);
      rows += product.lines.length;
    } else {
      batches.push([product]);
      rows = product.lines.length;
    }
  }
  return batches;
}
