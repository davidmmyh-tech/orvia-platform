import { describe, expect, it } from "vitest";
import { normalise, searchScore, withRecent } from "./search-rules";

describe("search rules", () => {
  it("compares Arabic written several ways as one, and ignores case and diacritics", () => {
    expect(normalise("  أوردرات  الإعدادات ")).toBe("اوردرات الاعدادات");
    expect(normalise("مكتبةٌ")).toBe("مكتبه");
    expect(normalise("Orders")).toBe("orders");
  });

  it("finds an entry by any word of its label or keywords, in either language, and puts a label that starts with it first", () => {
    expect(searchScore("nav.orders", "ord", ["Orders", "الطلبات"])).toBe(1);
    expect(searchScore("nav.orders", "الطلب", ["Orders", "الطلبات"])).toBeGreaterThan(0);
    expect(searchScore("nav.orders", "ord sal", ["Orders", "Sales"])).toBeGreaterThan(0);
    expect(searchScore("nav.orders", "files", ["Orders", "الطلبات"])).toBe(0);
    expect(searchScore("nav.orders", "", ["Orders"])).toBe(1);
    expect(searchScore("x", "settings", ["Store settings"])).toBeLessThan(1);
  });

  it("keeps the latest choices first, once each, up to the limit", () => {
    expect(withRecent(["a", "b", "c"], "b", 3)).toEqual(["b", "a", "c"]);
    expect(withRecent(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
  });
});
