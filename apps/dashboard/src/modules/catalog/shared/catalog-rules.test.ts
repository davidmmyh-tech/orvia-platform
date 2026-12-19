import { describe, expect, it } from "vitest";
import { formatMoney, fromMinor, localText, moved, toMinor, variantName } from "./catalog-rules";

describe("the catalog's shared rules", () => {
  it("reads a text in the page's language, or the other one when that is all there is", () => {
    expect(localText({ en: "Shirt", ar: "قميص" }, "ar")).toBe("قميص");
    expect(localText({ en: "Shirt", ar: "" }, "ar")).toBe("Shirt");
    expect(localText({ en: "", ar: "" }, "en")).toBe("");
  });

  it("turns what is typed into whole minor units, by the store's currency", () => {
    expect(toMinor("120", 2)).toBe(12000);
    expect(toMinor(" 120.5 ", 2)).toBe(12050);
    expect(toMinor("0,99", 2)).toBe(99);
    expect(toMinor("1.250", 3)).toBe(1250);
    expect(toMinor("500", 0)).toBe(500);
    expect(toMinor("", 2)).toBeNull();
    for (const bad of ["12.345", "-5", "abc", "1e3", "1.", "5.5.5"]) expect(toMinor(bad, 2), bad).toBeUndefined();
    expect(toMinor("5.5", 0)).toBeUndefined();
  });

  it("shows minor units as an amount again", () => {
    expect(fromMinor(12050, 2)).toBe("120.50");
    expect(fromMinor(500, 0)).toBe("500");
    expect(fromMinor(null, 2)).toBe("");
    expect(formatMoney(12050, "EGP", 2, "en")).toContain("120.50");
  });

  it("names a variant by its values, in the options' order", () => {
    const options = [
      { id: "o1", name: { en: "Colour", ar: "" }, values: [{ id: "red", label: { en: "Red", ar: "أحمر" } }] },
      { id: "o2", name: { en: "Size", ar: "" }, values: [{ id: "l", label: { en: "Large", ar: "" } }] },
    ];
    const variant = { values: [{ optionId: "o2", valueId: "l" }, { optionId: "o1", valueId: "red" }] };
    expect(variantName(variant, options, "en")).toBe("Red / Large");
    expect(variantName(variant, options, "ar")).toBe("أحمر / Large");
    expect(variantName({ values: [] }, [], "en")).toBe("");
  });

  it("moves an item one place, and leaves the list alone at its ends", () => {
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moved(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});
