import { type CatalogLanguage, isWritten, type LocalText, MAX_OPTIONS, MAX_VALUES, MAX_VARIANTS } from "./catalog-rules";

/**
 * A product's state, and what changing its options does to its variants
 * (docs/features/commerce/catalog.md). Pure: the services read, ask here, and write what is planned.
 */
export const PRODUCT_STATES = ["draft", "ready", "published"] as const;
export type ProductState = (typeof PRODUCT_STATES)[number];
/** What stands between a product and "ready", in the order the form shows it. */
export const PRODUCT_MISSING = ["currency", "title", "price", "stock"] as const;
export type ProductMissing = (typeof PRODUCT_MISSING)[number];

export interface StoreCatalogFacts {
  currency: string | null;
  languages: readonly CatalogLanguage[];
  /** Whether a title is needed in every language of the store, or in one. */
  textInAll: boolean;
}

/** What a product still needs before it can be published. Empty: it is ready. */
export function missingOf(product: { title: LocalText; variants: ReadonlyArray<{ price: number | null; stock: number | null }> }, store: StoreCatalogFacts): ProductMissing[] {
  const languages = store.languages.length > 0 ? store.languages : (["en", "ar"] as const);
  const titled = store.textInAll ? languages.every((language) => product.title[language] !== "") : isWritten(product.title);
  const missing: Record<ProductMissing, boolean> = {
    currency: store.currency === null,
    title: !titled,
    price: product.variants.some((variant) => variant.price === null),
    stock: product.variants.some((variant) => variant.stock === null),
  };
  return PRODUCT_MISSING.filter((key) => missing[key]);
}

export const stateOf = (published: boolean, missing: readonly ProductMissing[]): ProductState => (published ? "published" : missing.length === 0 ? "ready" : "draft");

/** A variant's value ids as one text, the same whatever their order: what makes a combination unique on a product. */
export const combinationOf = (valueIds: readonly string[]): string => [...valueIds].sort().join(",");

export interface OptionNow {
  id: string;
  values: Array<{ id: string }>;
}
export interface VariantNow {
  id: string;
  /** Its value for each option, by the option's id. */
  values: Record<string, string>;
  stock: number | null;
}
export interface OptionWanted {
  /** An option the product has; left out for a new one. */
  id?: string;
  values: Array<{ id?: string }>;
}
export interface OptionsPlan {
  /** The options as they will be, in order, new ones with their ids. */
  options: Array<{ id: string; isNew: boolean; values: Array<{ id: string; isNew: boolean }> }>;
  /** The variants that stay, with their values as they will be. */
  kept: Array<{ id: string; values: Record<string, string>; combination: string }>;
  /** Variants that had a value which is gone. */
  removed: string[];
  /** Combinations to make. */
  made: Array<{ values: Record<string, string>; combination: string }>;
}
export const OPTIONS_RULES = ["too_many", "empty", "unknown", "in_stock", "would_collide", "too_many_variants"] as const;
export interface OptionsProblem {
  field: string;
  rule: (typeof OPTIONS_RULES)[number];
}

/**
 * What a new set of options does to a product (owner, 2026-12-19: keep what can be kept).
 * - A new option gives every variant its first value: stock, price and SKU stay where they are.
 * - A value that is gone takes its variants with it, refused while one of them has stock.
 * - An option that is gone is refused when two variants would then be the same combination.
 * - Names, labels and order are not looked at: they change no variant.
 * `all`: also make every combination that does not exist yet.
 */
export function planOptions(now: { options: readonly OptionNow[]; variants: readonly VariantNow[] }, wanted: readonly OptionWanted[], newId: () => string, all = false): OptionsPlan | { problems: OptionsProblem[] } {
  const problems: OptionsProblem[] = [];
  if (wanted.length > MAX_OPTIONS) problems.push({ field: "options", rule: "too_many" });
  const known = new Map(now.options.map((option) => [option.id, new Set(option.values.map((value) => value.id))]));
  wanted.forEach((option, at) => {
    if (option.values.length === 0) problems.push({ field: `options.${String(at)}.values`, rule: "empty" });
    if (option.values.length > MAX_VALUES) problems.push({ field: `options.${String(at)}.values`, rule: "too_many" });
    if (option.id !== undefined && !known.has(option.id)) problems.push({ field: `options.${String(at)}`, rule: "unknown" });
    option.values.forEach((value, valueAt) => {
      // A value belongs to its option: one named under a new option, or under another's, is not known.
      if (value.id !== undefined && !(option.id !== undefined && known.get(option.id)?.has(value.id))) problems.push({ field: `options.${String(at)}.values.${String(valueAt)}`, rule: "unknown" });
    });
  });
  const named = wanted.flatMap((option) => (option.id ? [option.id] : []));
  if (new Set(named).size !== named.length) problems.push({ field: "options", rule: "unknown" });
  if (problems.length > 0) return { problems };

  const options = wanted.map((option) => ({ id: option.id ?? newId(), isNew: option.id === undefined, values: option.values.map((value) => ({ id: value.id ?? newId(), isNew: value.id === undefined })) }));
  const staying = new Map(options.map((option) => [option.id, new Set(option.values.map((value) => value.id))]));

  const kept: OptionsPlan["kept"] = [];
  const removed: string[] = [];
  for (const variant of now.variants) {
    // Its value for an option that stays is gone: the combination no longer exists.
    const lost = Object.entries(variant.values).some(([optionId, valueId]) => staying.has(optionId) && !staying.get(optionId)!.has(valueId));
    if (lost) {
      if ((variant.stock ?? 0) > 0) problems.push({ field: "options", rule: "in_stock" });
      removed.push(variant.id);
      continue;
    }
    const values = Object.fromEntries(options.map((option) => [option.id, option.isNew ? option.values[0]!.id : variant.values[option.id]!]));
    kept.push({ id: variant.id, values, combination: combinationOf(Object.values(values)) });
  }
  if (new Set(kept.map((variant) => variant.combination)).size !== kept.length) problems.push({ field: "options", rule: "would_collide" });

  const made: OptionsPlan["made"] = [];
  if (all && options.length > 0) {
    const count = options.reduce((total, option) => total * option.values.length, 1);
    if (count > MAX_VARIANTS) problems.push({ field: "options", rule: "too_many_variants" });
    else {
      const have = new Set(kept.map((variant) => variant.combination));
      const every = options.reduce<Array<Record<string, string>>>((sets, option) => sets.flatMap((set) => option.values.map((value) => ({ ...set, [option.id]: value.id }))), [{}]);
      for (const values of every) if (!have.has(combinationOf(Object.values(values)))) made.push({ values, combination: combinationOf(Object.values(values)) });
    }
  }
  // A product always has something to buy: with no variant left, the first combination is made.
  if (kept.length + made.length === 0) {
    const values = Object.fromEntries(options.map((option) => [option.id, option.values[0]!.id]));
    made.push({ values, combination: combinationOf(Object.values(values)) });
  }
  if (kept.length + made.length > MAX_VARIANTS) problems.push({ field: "options", rule: "too_many_variants" });
  if (problems.length > 0) return { problems: [...new Map(problems.map((problem) => [`${problem.field}:${problem.rule}`, problem])).values()] };
  return { options, kept, removed, made };
}
