import { describe, expect, it } from "vitest";
import type { Discount } from "../../shared/discounts.service";
import { discountSchema, discountValues, toDiscountInput } from "./discount.schema";

const schema = discountSchema(2);
const blank = discountValues(undefined, 2, "en");
const issues = (values: object) => {
  const result = schema.safeParse({ ...blank, ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")}:${issue.message}`);
};

describe("a discount's form", () => {
  it("asks a code for a code, a name for one that applies by itself, and products when it is on products", () => {
    expect(issues({ code: "", value: "10" })).toEqual(["code:validation.required"]);
    expect(issues({ code: "a!", value: "10" })).toEqual(["code:discounts.form.code.invalid"]);
    expect(issues({ kind: "automatic", value: "10" })).toEqual(["name:discounts.form.name.required"]);
    expect(issues({ code: "SAVE", value: "10", target: "products" })).toEqual(["products:discounts.form.products.required"]);
  });

  it("mirrors the API's bounds on a percent, an amount, the uses and the days", () => {
    expect(issues({ code: "SAVE", value: "101" })).toEqual(["value:discounts.form.percent.invalid"]);
    expect(issues({ code: "SAVE", value: "12.5" })).toEqual(["value:discounts.form.percent.invalid"]);
    expect(issues({ code: "SAVE", valueKind: "fixed", value: "12.50" })).toEqual([]);
    expect(issues({ code: "SAVE", valueKind: "fixed", value: "0" })).toEqual(["value:catalog.variant.notAnAmount"]);
    expect(issues({ code: "SAVE", value: "10", usageLimit: "0", days: "367" })).toEqual(["usageLimit:discounts.form.wholeNumber", "days:discounts.form.days.invalid"]);
  });

  it("sends what the API reads: the code upper case, amounts in minor units, and nothing left empty", () => {
    const body = toDiscountInput({ ...blank, code: " save10 ", valueKind: "fixed", value: "12.50", minimum: "100", usageLimit: "5", oncePerShopper: true, days: "7" }, 2);
    expect(body).toEqual({ kind: "code", code: "SAVE10", name: { en: "", ar: "" }, valueKind: "fixed", value: 1250, target: "order", minimumSubtotal: 10000, usageLimit: 5, oncePerShopper: true, days: 7 });
    const automatic = toDiscountInput({ ...blank, kind: "automatic", name: { en: "Summer", ar: "" }, value: "10", target: "products", products: [{ id: "p1", title: "Bag" }], oncePerShopper: true, startsOn: "2027-01-01" }, 2);
    expect(automatic).toEqual({ kind: "automatic", name: { en: "Summer", ar: "" }, valueKind: "percent", value: 10, target: "products", productIds: ["p1"], oncePerShopper: false, startsOn: "2027-01-01" });
  });

  it("opens a saved discount with its values, and does not ask a start that has passed", () => {
    const saved = { id: "d1", kind: "code", code: "SAVE10", name: { en: "", ar: "" }, valueKind: "fixed", value: 1250, target: "order", products: [], minimumSubtotal: null, usageLimit: 5, used: 1, oncePerShopper: false, startsAt: "2027-01-01T00:00:00.000Z", endsAt: null, endedAt: null, startsOn: "2027-01-01", days: null, state: "active" } satisfies Discount;
    expect(discountValues(saved, 2, "en")).toMatchObject({ code: "SAVE10", value: "12.50", usageLimit: "5", startsOn: "", days: "" });
    expect(discountValues({ ...saved, state: "scheduled", days: 3 }, 2, "en")).toMatchObject({ startsOn: "2027-01-01", days: "3" });
  });
});
