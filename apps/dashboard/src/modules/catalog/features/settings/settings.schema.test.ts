import { describe, expect, it } from "vitest";
import type { Catalog, Spec } from "../../shared/catalog.service";
import { catalogSchema, catalogValues, categorySchema, categoryValues, specSchema, specValues, toCatalogBody, toSpecBody } from "./settings.schema";

const text = (en: string, ar = "") => ({ en, ar });
const keys = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) => (result.success ? [] : result.error!.issues.map((issue) => `${issue.path.join(".")}:${issue.message}`));
const catalog: Catalog = { currency: "EGP", minorUnits: 2, lowStock: null, textInAll: false, languages: ["en", "ar"], canManage: true, products: 0 };

describe("the store's catalog settings", () => {
  it("opens with the store's settings and sends them; there is no currency to send", () => {
    expect(catalogValues(catalog)).toEqual({ lowStock: "", textInAll: false });
    expect(toCatalogBody({ lowStock: "5", textInAll: true })).toEqual({ lowStock: 5, textInAll: true });
    expect(catalogValues({ ...catalog, lowStock: 3 })).toEqual({ lowStock: "3", textInAll: false });
    expect(toCatalogBody({ lowStock: "", textInAll: false })).toEqual({ lowStock: null, textInAll: false });
  });

  it("refuses a low-stock number that is not a count", () => {
    expect(keys(catalogSchema.safeParse({ lowStock: "2.5", textInAll: false }))).toEqual(["lowStock:catalog.variant.notACount"]);
    expect(keys(catalogSchema.safeParse({ lowStock: "0", textInAll: false }))).toEqual([]);
  });
});

describe("a category", () => {
  it("needs a name in one language", () => {
    expect(keys(categorySchema.safeParse(categoryValues()))).toEqual(["name.root:validation.required"]);
    expect(keys(categorySchema.safeParse({ name: text("", "هدايا") }))).toEqual([]);
    expect(keys(categorySchema.safeParse({ name: text("a".repeat(61)) }))).toEqual(["name.en:validation.tooLong"]);
  });
});

describe("a spec", () => {
  const fit: Spec = { id: "s1", name: text("Fit"), type: "choice", choices: [{ id: "c1", label: text("Slim") }], filterable: true };

  it("needs a name, and a choice needs at least one named choice", () => {
    expect(keys(specSchema.safeParse(specValues()))).toEqual(["name.root:validation.required"]);
    expect(keys(specSchema.safeParse({ ...specValues(fit), choices: [] }))).toEqual(["choices:catalog.spec.choices.empty"]);
    expect(keys(specSchema.safeParse({ ...specValues(fit), choices: [{ label: text("") }] }))).toEqual(["choices.0.label.root:validation.required"]);
    expect(keys(specSchema.safeParse(specValues(fit)))).toEqual([]);
  });

  it("sends its type only when new, and choices only for a choice", () => {
    expect(toSpecBody(specValues(fit), true)).toEqual({ name: text("Fit"), choices: [{ id: "c1", label: text("Slim") }], filterable: true });
    expect(toSpecBody({ ...specValues(), name: text("Weight"), type: "number", filterable: true }, false)).toEqual({ name: text("Weight"), type: "number" });
  });
});
