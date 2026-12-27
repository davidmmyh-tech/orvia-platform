import { inLanguage, isWritten, type LocalText, MAX_OPTIONS, STORE_CURRENCY, STORE_MINOR_UNITS } from "./catalog-rules";
import type { CatalogLanguage } from "./catalog-rules";
import type { ProductDto, SpecDto } from "./catalog.dto";

/**
 * A store's products as one CSV file (docs/features/commerce/catalog.md, Exporting products): a
 * row per variant, the product's own columns repeated on each, so a spreadsheet can sort and
 * filter it. The column names are fixed keys in English, for a person and for another shop's
 * import; a store's specs add a column each, by name. Pure.
 */

/** Excel reads a CSV as UTF-8 only when it opens with this mark; without it Arabic is unreadable there. */
export const CSV_START = "\uFEFF";
const LINE = "\r\n";
/** Between several values of one cell: a comma may be part of a name. */
const LIST = " | ";

const OPTION_COLUMNS = Array.from({ length: MAX_OPTIONS }, (_, at) => [`option_${String(at + 1)}`, `value_${String(at + 1)}`]).flat();
const COLUMNS = [
  "product_id", "address", "state", "archived", "featured", "title_en", "title_ar", "description_en", "description_ar", "categories",
  ...OPTION_COLUMNS,
  "variant_id", "sku", "currency", "price", "sale_price", "cost", "stock",
  "pictures", "variant_picture", "details_en", "details_ar", "asked_from_buyer", "created_at", "updated_at",
] as const;

type Cell = string | number | boolean | null;

/**
 * One cell. A number is written as it is; a text is quoted when it needs it, and one a
 * spreadsheet would run as a formula (it opens with =, +, -, @ or a control character) is given
 * a leading apostrophe, which is shown as text there.
 */
export function csvCell(value: Cell): string {
  if (value === null) return "";
  if (typeof value !== "string") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const csvLine = (cells: readonly Cell[]): string => cells.map(csvCell).join(",") + LINE;

/** Whole minor units as a decimal amount: 12050 is 120.50. */
const amount = (minor: number | null): string | null => (minor === null ? null : (minor / 10 ** STORE_MINOR_UNITS).toFixed(STORE_MINOR_UNITS));

/** The words of a formatted document, a line per block: its look is left out. */
export function plainTextOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const { type, text, content } = node as { type?: unknown; text?: unknown; content?: unknown };
  if (typeof text === "string") return text;
  if (type === "hardBreak") return "\n";
  if (!Array.isArray(content)) return "";
  const inline = content.some((child) => child && typeof child === "object" && ["text", "hardBreak"].includes((child as { type?: string }).type ?? ""));
  return content.map(plainTextOf).filter((part) => part !== "").join(inline ? "" : "\n");
}

export interface ExportFacts {
  /** The store's default language: names (an option, a category, a spec) are written in it, or in the one they have. */
  language: CatalogLanguage;
  specs: readonly SpecDto[];
  categories: ReadonlyMap<string, LocalText>;
}

/** The first line: the fixed columns, then the store's specs by name. */
export const headerLine = ({ language, specs }: ExportFacts): string => csvLine([...COLUMNS, ...specs.map((spec) => `spec: ${inLanguage(spec.name, language)}`)]);

/** A product's lines, one per variant. */
export function productLines(product: ProductDto, { language, specs, categories }: ExportFacts): string {
  const name = (text: LocalText) => inLanguage(text, language);
  const details = (of: CatalogLanguage) =>
    product.sections
      .filter((section) => section.content[of] !== null)
      .map((section) => [section.title[of], plainTextOf(section.content[of])].filter(Boolean).join("\n"))
      .join("\n\n");
  const specCells = specs.map((spec): Cell => {
    const value = product.specs.find((each) => each.specId === spec.id);
    if (!value) return null;
    if (value.text) return isWritten(value.text) ? name(value.text) : null;
    if (value.number !== null) return value.number;
    const choice = spec.choices.find((each) => each.id === value.choiceId);
    return choice ? name(choice.label) : null;
  });
  const before: Cell[] = [
    product.id, product.slug, product.state, product.archived, product.featured, product.title.en, product.title.ar, product.description.en, product.description.ar,
    product.categoryIds.flatMap((id) => categories.get(id) ?? []).map(name).join(LIST),
  ];
  const after: Cell[] = [
    details("en"), details("ar"), product.buyerFields.map((field) => name(field.label)).join(LIST), product.createdAt, product.updatedAt, ...specCells,
  ];
  return product.variants
    .map((variant) => {
      const options = Array.from({ length: MAX_OPTIONS }, (_, at): Cell[] => {
        const option = product.options[at];
        const chosen = option && variant.values.find((value) => value.optionId === option.id);
        const value = chosen && option.values.find((each) => each.id === chosen.valueId);
        return [option ? name(option.name) : null, value ? name(value.label) : null];
      }).flat();
      return csvLine([
        ...before, ...options,
        variant.id, variant.sku, STORE_CURRENCY, amount(variant.price), amount(variant.salePrice), amount(variant.cost), variant.stock,
        product.pictures.map((picture) => picture.fileId).join(LIST), variant.pictureFileId,
        ...after,
      ]);
    })
    .join("");
}
