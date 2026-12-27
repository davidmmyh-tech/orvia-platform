import { describe, expect, it } from "vitest";
import { bodyOf, type FieldId, groupsFor, hasTitle, type Matches, suggest, withColumn } from "./import-fields";

const both = ["en", "ar"] as const;
const columns = (...names: string[]) => names.map((name) => ({ name, sample: name === "الاسم" || name === "Item" ? "شنطة" : "x" }));
/** Each matched field with its column's name, or its default. */
const matched = (names: string[], languages: readonly ("en" | "ar")[] = both, specs: Parameters<typeof suggest>[2] = []) =>
  Object.fromEntries(Object.entries(suggest(columns(...names), languages, specs)).map(([field, match]) => [field, match!.column === null ? `=${match!.fallback}` : names[match!.column]]));

describe("matching a file's columns", () => {
  it("knows our own export", () => {
    const names = ["product_id", "address", "title_en", "title_ar", "categories", "option_1", "value_1", "sku", "price", "sale_price", "cost", "stock", "spec: Material"];
    expect(matched(names, both, [{ id: "m", name: { en: "Material", ar: "" } }])).toEqual({
      product: "product_id", slug: "address", title_en: "title_en", title_ar: "title_ar", categories: "categories", option_1: "option_1", value_1: "value_1", sku: "sku", price: "price", sale_price: "sale_price", cost: "cost", stock: "stock", "spec:m": "spec: Material",
    });
  });

  it("knows another shop's export", () => {
    expect(matched(["Handle", "Title", "Body (HTML)", "Type", "Option1 Name", "Option1 Value", "Variant SKU", "Variant Inventory Qty", "Variant Price", "Variant Compare At Price", "Cost per item"])).toEqual({
      product: "Handle", slug: "Handle", title_en: "Title", description_en: "Body (HTML)", categories: "Type", option_1: "Option1 Name", value_1: "Option1 Value", sku: "Variant SKU", stock: "Variant Inventory Qty", price: "Variant Price", compare_price: "Variant Compare At Price", cost: "Cost per item",
    });
  });

  it("knows a sheet written by hand, in Arabic or English, and tells a name's language by what is in it", () => {
    expect(matched(["الاسم", "السعر", "الكميه", "المقاس", "اللون", "ملاحظات"])).toEqual({ title_ar: "الاسم", price: "السعر", stock: "الكميه", value_1: "المقاس", option_1: "=المقاس", value_2: "اللون", option_2: "=اللون" });
    expect(matched(["Item", "PRICE "])).toEqual({ title_ar: "Item", price: "PRICE " });
    // A store in one language has one name to fill.
    expect(matched(["Item"], ["en"])).toEqual({ title_en: "Item" });
  });
});

describe("what is sent", () => {
  const sheet = { name: "s", columns: columns("Name", "Notes", "Size"), rows: [{ line: 2, cells: ["Tote", "secret", "S"] }, { line: 3, cells: ["Mug"] }] };
  const shown = new Set<FieldId>(groupsFor(both, []).flatMap((group) => group.fields));

  it("sends only the columns that are used, with the defaults, and an option's name only with its values", () => {
    const matches: Matches = { title_en: { column: 0, fallback: "" }, value_1: { column: 2, fallback: "" }, option_1: { column: null, fallback: " Size " }, option_2: { column: null, fallback: "Colour" }, price: { column: null, fallback: "10" }, sku: { column: null, fallback: "" } };
    expect(bodyOf(sheet, matches, shown)).toEqual({
      fields: [{ field: "title_en", column: 0 }, { field: "value_1", column: 1 }, { field: "option_1", default: "Size" }, { field: "price", default: "10" }],
      rows: [{ line: 2, cells: ["Tote", "S"] }, { line: 3, cells: ["Mug", ""] }],
    });
  });

  it("names an option after the column chosen for its values, unless it has a name", () => {
    expect(withColumn({}, "value_1", 2, sheet.columns)).toEqual({ value_1: { column: 2, fallback: "" }, option_1: { column: null, fallback: "Size" } });
    expect(withColumn({ option_1: { column: null, fallback: "Fit" } }, "value_1", 2, sheet.columns).option_1).toEqual({ column: null, fallback: "Fit" });
  });

  it("needs a column of names", () => {
    expect(hasTitle({ title_en: { column: null, fallback: "Same name" } })).toBe(false);
    expect(hasTitle({ title_ar: { column: 0, fallback: "" } })).toBe(true);
  });
});
