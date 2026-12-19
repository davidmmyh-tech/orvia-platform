import { describe, expect, it } from "vitest";
import type { BuyerField, Product, ProductOption, ProductVariant, Spec } from "../../shared/catalog.service";
import { buyerFieldSchema, buyerFieldValues, detailsSchema, detailsValues, optionSchema, optionValues, specFormValues, specProblems, toBuyerFields, toOptionsBody, toSpecValues, toVariantBody, variantSchema, variantValues } from "./product.schema";

const text = (en: string, ar = "") => ({ en, ar });
const keys = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) => (result.success ? [] : result.error!.issues.map((issue) => `${issue.path.join(".")}:${issue.message}`));

describe("a product's details", () => {
  const product = { title: text("Test product 1"), description: text(""), slug: "test-product-1", featured: false } as Product;

  it("opens with the product's own and needs a title in one language and an address that can be one", () => {
    expect(detailsValues(product)).toEqual({ title: text("Test product 1"), description: text(""), slug: "test-product-1", featured: false });
    expect(keys(detailsSchema.safeParse(detailsValues(product)))).toEqual([]);
    expect(keys(detailsSchema.safeParse({ ...detailsValues(product), title: text("", " ") }))).toEqual(["title.root:catalog.problem.title.required"]);
    expect(keys(detailsSchema.safeParse({ ...detailsValues(product), title: text("", "منتج") }))).toEqual([]);
    expect(keys(detailsSchema.safeParse({ ...detailsValues(product), slug: "Not An Address" }))).toEqual(["slug:catalog.problem.slug.invalid"]);
    expect(keys(detailsSchema.safeParse({ ...detailsValues(product), title: text("a".repeat(121)) }))).toEqual(["title.en:validation.tooLong"]);
  });
});

describe("a variant's price, cost and stock", () => {
  const variant = { price: 12050, salePrice: null, cost: 4000, stock: 7, sku: "TEST-1", pictureFileId: null } as ProductVariant;

  it("opens with amounts as a person types them and sends whole minor units", () => {
    const values = variantValues(variant, 2);
    expect(values).toEqual({ price: "120.50", salePrice: "", cost: "40.00", stock: "7", sku: "TEST-1", pictureFileId: "" });
    expect(toVariantBody({ ...values, salePrice: "99.9", sku: "", pictureFileId: "f1" }, 2)).toEqual({ price: 12050, salePrice: 9990, cost: 4000, sku: null, pictureFileId: "f1", stock: 7 });
    expect(toVariantBody(values, 2).pictureFileId).toBeNull();
    // A stock number is given, never cleared: left empty, it is not sent.
    expect(toVariantBody({ ...values, stock: "" }, 2)).not.toHaveProperty("stock");
  });

  it("refuses what is not an amount or a count, and a sale price that is not under the price", () => {
    const check = (values: object) => keys(variantSchema(2).safeParse({ price: "100", salePrice: "", cost: "", stock: "", sku: "", pictureFileId: "", ...values }));
    expect(check({})).toEqual([]);
    expect(check({ price: "12.345" })).toEqual(["price:catalog.variant.notAnAmount"]);
    expect(check({ cost: "abc" })).toEqual(["cost:catalog.variant.notAnAmount"]);
    expect(check({ stock: "1.5" })).toEqual(["stock:catalog.variant.notACount"]);
    expect(check({ stock: "1000001" })).toEqual(["stock:catalog.variant.notACount"]);
    expect(check({ salePrice: "100" })).toEqual(["salePrice:catalog.problem.salePrice.under_price"]);
    expect(check({ price: "", salePrice: "50" })).toEqual(["salePrice:catalog.problem.salePrice.under_price"]);
    expect(check({ salePrice: "99.99" })).toEqual([]);
    expect(keys(variantSchema(0).safeParse({ price: "100.5", salePrice: "", cost: "", stock: "", sku: "", pictureFileId: "" }))).toEqual(["price:catalog.variant.notAnAmount"]);
  });
});

describe("a product's options", () => {
  const options: ProductOption[] = [
    { id: "o1", name: text("Colour"), values: [{ id: "v1", label: text("Red") }] },
    { id: "o2", name: text("Size"), values: [{ id: "v2", label: text("Large") }] },
  ];

  it("needs a name and at least one named value", () => {
    expect(keys(optionSchema.safeParse(optionValues()))).toEqual(["name.root:validation.required", "values.0.label.root:validation.required"]);
    expect(keys(optionSchema.safeParse({ name: text("Colour"), values: [] }))).toEqual(["values:catalog.problem.values.empty"]);
    expect(keys(optionSchema.safeParse(optionValues(options[0])))).toEqual([]);
  });

  it("sends the whole set with one changed, added or removed, each kept by its id", () => {
    const edited = { name: text("Color"), values: [{ id: "v1", label: text("Red") }, { label: text("Blue") }] };
    expect(toOptionsBody(options, 0, edited, false).options).toEqual([{ id: "o1", ...edited }, { id: "o2", name: text("Size"), values: [{ id: "v2", label: text("Large") }] }]);
    expect(toOptionsBody(options, 2, edited, true)).toMatchObject({ allCombinations: true, options: [{ id: "o1" }, { id: "o2" }, { name: text("Color") }] });
    expect(toOptionsBody(options, 2, edited, true).options[2]).not.toHaveProperty("id");
    expect(toOptionsBody(options, 0, null, false).options.map((option) => option.id)).toEqual(["o2"]);
  });
});

describe("what a product asks the shopper", () => {
  const fields: BuyerField[] = [{ id: "f1", label: text("Engraving"), required: true, maxLength: 30 }];

  it("needs a label and a longest answer between 1 and 500", () => {
    expect(keys(buyerFieldSchema.safeParse(buyerFieldValues()))).toEqual(["label.root:validation.required"]);
    expect(keys(buyerFieldSchema.safeParse({ ...buyerFieldValues(fields[0]), maxLength: "501" }))).toEqual(["maxLength:catalog.buyer.maxLength.invalid"]);
    expect(keys(buyerFieldSchema.safeParse({ ...buyerFieldValues(fields[0]), maxLength: "0" }))).toEqual(["maxLength:catalog.buyer.maxLength.invalid"]);
    expect(keys(buyerFieldSchema.safeParse(buyerFieldValues(fields[0])))).toEqual([]);
  });

  it("sends the whole list with one changed, added or removed", () => {
    const note = { label: text("A note"), required: false, maxLength: "120" };
    expect(toBuyerFields(fields, 1, note)).toEqual([{ id: "f1", label: text("Engraving"), required: true, maxLength: 30 }, { label: text("A note"), required: false, maxLength: 120 }]);
    expect(toBuyerFields(fields, 0, note)).toEqual([{ id: "f1", label: text("A note"), required: false, maxLength: 120 }]);
    expect(toBuyerFields(fields, 0, null)).toEqual([]);
  });
});

describe("a product's values for the store's specs", () => {
  const specs: Spec[] = [
    { id: "material", name: text("Material"), type: "text", choices: [], filterable: false },
    { id: "weight", name: text("Weight"), type: "number", choices: [], filterable: false },
    { id: "fit", name: text("Fit"), type: "choice", choices: [{ id: "slim", label: text("Slim") }], filterable: true },
  ];

  it("opens with what the product states and sends only what is filled", () => {
    const values = specFormValues(specs, [{ specId: "weight", text: null, number: 250.5, choiceId: null }]);
    expect(values).toEqual({ material: { text: text(""), number: "", choiceId: "" }, weight: { text: text(""), number: "250.5", choiceId: "" }, fit: { text: text(""), number: "", choiceId: "" } });
    expect(toSpecValues(specs, values)).toEqual([{ specId: "weight", number: 250.5 }]);
    expect(toSpecValues(specs, { ...values, material: { ...values.material!, text: text("Test cotton") }, weight: { ...values.weight!, number: "0,5" }, fit: { ...values.fit!, choiceId: "slim" } })).toEqual([
      { specId: "material", text: text("Test cotton") },
      { specId: "weight", number: 0.5 },
      { specId: "fit", choiceId: "slim" },
    ]);
  });

  it("names the specs whose value cannot be sent", () => {
    const values = specFormValues(specs, []);
    expect(specProblems(specs, values)).toEqual([]);
    expect(specProblems(specs, { ...values, weight: { ...values.weight!, number: "heavy" }, material: { ...values.material!, text: text("a".repeat(201)) } })).toEqual(["material", "weight"]);
  });
});
