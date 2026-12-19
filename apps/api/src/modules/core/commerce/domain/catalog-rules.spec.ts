import { freeSlug, keepsPerUnit, minorUnits, slugFrom, suggestCurrency, textOf, tidyText } from "./catalog-rules";
import { combinationOf, missingOf, planOptions, stateOf } from "./product-rules";

const ids = () => {
  let n = 0;
  return () => `new-${String((n += 1))}`;
};
const size = { id: "size", values: [{ id: "s" }, { id: "m" }] };
const colour = { id: "colour", values: [{ id: "red" }, { id: "blue" }] };
const variant = (id: string, values: Record<string, string>, stock: number | null = 0) => ({ id, values, stock });

describe("the catalog's small rules (docs/features/commerce/catalog.md)", () => {
  it("reads a text in both languages whatever is stored, and tidies what a person typed", () => {
    expect(textOf(null)).toEqual({ en: "", ar: "" });
    expect(textOf({ en: "Test", ar: 4 })).toEqual({ en: "Test", ar: "" });
    expect(tidyText({ en: "  Test   product 1 " }, { en: "", ar: "قديم" })).toEqual({ en: "Test product 1", ar: "قديم" });
  });

  it("makes an address from a title, and a free one when it is taken", () => {
    expect(slugFrom("Test Product 1!", "product")).toBe("test-product-1");
    expect(slugFrom("منتج", "product")).toBe("product");
    expect(freeSlug("test", new Set())).toBe("test");
    expect(freeSlug("test", new Set(["test", "test-2"]))).toBe("test-3");
  });

  it("knows a currency's minor units and suggests one for a country", () => {
    expect([minorUnits("EGP"), minorUnits("KWD"), minorUnits("JPY")]).toEqual([2, 3, 0]);
    expect([suggestCurrency("EG"), suggestCurrency("FR"), suggestCurrency("ZZ"), suggestCurrency(null)]).toEqual(["EGP", "EUR", "USD", "USD"]);
  });

  it("works out what the merchant keeps from a unit only where a cost was given", () => {
    expect(keepsPerUnit({ price: 10000, salePrice: null, cost: 6000 })).toBe(4000);
    expect(keepsPerUnit({ price: 10000, salePrice: 8000, cost: 6000 })).toBe(2000);
    expect(keepsPerUnit({ price: 10000, salePrice: null, cost: null })).toBeNull();
    expect(keepsPerUnit({ price: null, salePrice: null, cost: 100 })).toBeNull();
  });
});

describe("a product's state", () => {
  const store = { currency: "EGP", languages: ["en", "ar"] as const, textInAll: false };
  const whole = { title: { en: "Test product 1", ar: "" }, variants: [{ price: 100, stock: 3 }] };

  it("is ready when nothing is missing, and says what is", () => {
    expect(missingOf(whole, store)).toEqual([]);
    expect(stateOf(false, [])).toBe("ready");
    const bare = { title: { en: "", ar: "" }, variants: [{ price: null, stock: 0 }, { price: 5, stock: null }] };
    expect(missingOf(bare, { ...store, currency: null })).toEqual(["currency", "title", "price", "stock"]);
    expect(stateOf(false, ["stock"])).toBe("draft");
    expect(stateOf(true, [])).toBe("published");
  });

  it("asks for the title in one of the store's languages, or in all where the store says so", () => {
    expect(missingOf(whole, { ...store, textInAll: true })).toEqual(["title"]);
    expect(missingOf(whole, { ...store, languages: ["en"], textInAll: true })).toEqual([]);
    expect(missingOf({ ...whole, title: { en: "A", ar: "ب" } }, { ...store, textInAll: true })).toEqual([]);
  });
});

describe("changing a product's options", () => {
  it("is the same combination whatever the order of its values", () => {
    expect(combinationOf(["b", "a"])).toBe(combinationOf(["a", "b"]));
    expect(combinationOf([])).toBe("");
  });

  it("gives the one variant of a product with no options the first value of each new option, and makes the rest only when asked", () => {
    const now = { options: [], variants: [variant("only", {}, 5)] };
    const wanted = [{ values: [{}, {}] }, { values: [{}] }];
    const plan = planOptions(now, wanted, ids());
    if ("problems" in plan) throw new Error("refused");
    expect(plan.options.map((option) => option.values.map((value) => value.id))).toEqual([["new-2", "new-3"], ["new-5"]]);
    expect(plan.kept).toEqual([{ id: "only", values: { "new-1": "new-2", "new-4": "new-5" }, combination: combinationOf(["new-2", "new-5"]) }]);
    expect(plan.made).toEqual([]);
    const all = planOptions(now, wanted, ids(), true);
    if ("problems" in all) throw new Error("refused");
    expect(all.made).toEqual([{ values: { "new-1": "new-3", "new-4": "new-5" }, combination: combinationOf(["new-3", "new-5"]) }]);
  });

  it("keeps every variant when an option is added to a product that has some", () => {
    const now = { options: [size], variants: [variant("a", { size: "s" }, 4), variant("b", { size: "m" }, 0)] };
    const plan = planOptions(now, [size, { values: [{}, {}] }], ids());
    if ("problems" in plan) throw new Error("refused");
    expect(plan.removed).toEqual([]);
    expect(plan.kept.map((kept) => kept.values)).toEqual([
      { size: "s", "new-1": "new-2" },
      { size: "m", "new-1": "new-2" },
    ]);
  });

  it("removes a value's variants, and refuses while one of them has stock", () => {
    const now = { options: [size, colour], variants: [variant("a", { size: "s", colour: "red" }, 0), variant("b", { size: "s", colour: "blue" }, 2), variant("c", { size: "m", colour: "red" }, null)] };
    const plan = planOptions(now, [size, { id: "colour", values: [{ id: "blue" }] }], ids());
    if ("problems" in plan) throw new Error("refused");
    expect(plan.removed).toEqual(["a", "c"]);
    expect(plan.kept.map((kept) => kept.id)).toEqual(["b"]);
    expect(planOptions(now, [size, { id: "colour", values: [{ id: "red" }] }], ids())).toEqual({ problems: [{ field: "options", rule: "in_stock" }] });
  });

  it("refuses to drop an option when two variants would become the same, and allows it when none would", () => {
    const both = { options: [size, colour], variants: [variant("a", { size: "s", colour: "red" }), variant("b", { size: "s", colour: "blue" })] };
    expect(planOptions(both, [size], ids())).toEqual({ problems: [{ field: "options", rule: "would_collide" }] });
    const plan = planOptions(both, [colour], ids());
    if ("problems" in plan) throw new Error("refused");
    expect(plan.kept.map((kept) => kept.combination)).toEqual(["red", "blue"]);
    // Every option gone: the one variant left is the product's one hidden variant again.
    const one = planOptions({ options: [size], variants: [variant("a", { size: "s" }, 9)] }, [], ids());
    if ("problems" in one) throw new Error("refused");
    expect(one.kept).toEqual([{ id: "a", values: {}, combination: "" }]);
  });

  it("changes nothing for a new name or order: the same ids are the same variants", () => {
    const now = { options: [size, colour], variants: [variant("a", { size: "s", colour: "red" }, 7)] };
    const reordered = [
      { id: "colour", values: [{ id: "blue" }, { id: "red" }] },
      { id: "size", values: [{ id: "m" }, { id: "s" }] },
    ];
    const plan = planOptions(now, reordered, ids());
    if ("problems" in plan) throw new Error("refused");
    expect(plan).toMatchObject({ removed: [], made: [], kept: [{ id: "a", values: { size: "s", colour: "red" } }] });
  });

  it("refuses what is out of bounds or not the product's own", () => {
    const now = { options: [size], variants: [variant("a", { size: "s" })] };
    const rules = (wanted: Parameters<typeof planOptions>[1], all = false) => {
      const plan = planOptions(now, wanted, ids(), all);
      return "problems" in plan ? plan.problems.map((problem) => `${problem.field}:${problem.rule}`) : [];
    };
    const one = { values: [{}] };
    expect(rules([one, one, one, one])).toEqual(["options:too_many"]);
    expect(rules([{ id: "size", values: [] }])).toEqual(["options.0.values:empty"]);
    expect(rules([{ id: "nope", values: [{}] }])).toEqual(["options.0:unknown"]);
    expect(rules([{ values: [{ id: "s" }] }])).toEqual(["options.0.values.0:unknown"]);
    const many = (length: number) => ({ values: Array.from({ length }, () => ({})) });
    expect(rules([{ id: "size", values: [{ id: "s" }] }, many(11), many(10)], true)).toEqual(["options:too_many_variants"]);
  });
});
