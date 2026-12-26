import { offerLine, amountAgain, amountOf, bestOf, type DiscountRule, isCode, normalCode, pageDiscount, stateOf, unitOff, windowOf } from "./discount-rules";

const rule = (over: Partial<DiscountRule> = {}): DiscountRule => ({ id: "d1", kind: "automatic", valueKind: "percent", value: 10, target: "order", productIds: [], minimumSubtotal: null, ...over });
const lines = [
  { productId: "p1", unitPrice: 999, quantity: 2 },
  { productId: "p2", unitPrice: 5000, quantity: 1 },
];
const subtotal = 999 * 2 + 5000;

describe("discount rules", () => {
  it("reads a code the way it is kept", () => {
    expect(normalCode("  save10 ")).toBe("SAVE10");
    expect(isCode("SAVE10")).toBe(true);
    expect(isCode("NO")).toBe(false);
    expect(isCode("HAS SPACE")).toBe(false);
  });

  it("rounds a share down to the minor unit, and never takes a piece below zero", () => {
    expect(unitOff({ valueKind: "percent", value: 15 }, 999)).toBe(149);
    expect(unitOff({ valueKind: "fixed", value: 7000 }, 5000)).toBe(5000);
  });

  it("takes off each piece of the products it names, or a share or an amount of the order", () => {
    expect(amountOf(rule({ target: "products", productIds: ["p1"], valueKind: "percent", value: 15 }), lines, subtotal)).toBe(149 * 2);
    expect(amountOf(rule({ target: "products", productIds: ["p2"], valueKind: "fixed", value: 500 }), lines, subtotal)).toBe(500);
    expect(amountOf(rule({ valueKind: "percent", value: 10 }), lines, subtotal)).toBe(699);
    expect(amountOf(rule({ valueKind: "fixed", value: 100_000 }), lines, subtotal)).toBe(subtotal);
  });

  it("picks the one that saves the most, a code on equal savings, and none below its minimum", () => {
    const product = rule({ id: "product", target: "products", productIds: ["p2"], valueKind: "percent", value: 20 });
    const order = rule({ id: "order", valueKind: "fixed", value: 500 });
    expect(bestOf([order, product], lines, subtotal)).toEqual({ rule: product, amount: 1000 });
    const code = rule({ id: "code", kind: "code", valueKind: "fixed", value: 1000 });
    expect(bestOf([product, code], lines, subtotal)?.rule.id).toBe("code");
    expect(bestOf([rule({ minimumSubtotal: subtotal + 1 })], lines, subtotal)).toBeNull();
    expect(bestOf([rule({ target: "products", productIds: ["p9"] })], lines, subtotal)).toBeNull();
  });

  it("shows only an automatic discount on products with no minimum on a product's page", () => {
    const rules = [
      rule({ target: "products", productIds: ["p1"], value: 10 }),
      rule({ target: "products", productIds: ["p1"], value: 50, kind: "code" }),
      rule({ target: "products", productIds: ["p1"], value: 40, minimumSubtotal: 100 }),
      rule({ value: 30 }),
    ];
    expect(pageDiscount(rules, "p1", 1000)).toBe(100);
    expect(pageDiscount(rules, "p2", 1000)).toBe(0);
  });

  it("says where one stands in time and count", () => {
    const now = new Date("2027-03-01T10:00:00Z");
    const base = { startsAt: new Date("2027-03-01T00:00:00Z"), endsAt: null, endedAt: null, usageLimit: null, used: 0 };
    expect(stateOf(base, now)).toBe("active");
    expect(stateOf({ ...base, startsAt: new Date("2027-03-02T00:00:00Z") }, now)).toBe("scheduled");
    expect(stateOf({ ...base, endsAt: now }, now)).toBe("ended");
    expect(stateOf({ ...base, usageLimit: 3, used: 3 }, now)).toBe("used_up");
    expect(stateOf({ ...base, usageLimit: 3, used: 3, endedAt: now }, now)).toBe("ended");
  });

  it("runs from now or from a day's start, and ends at midnight the store's time", () => {
    const now = new Date("2027-03-01T10:00:00Z");
    // Cairo is two hours ahead in March.
    expect(windowOf(now, "Africa/Cairo", null, 7)).toEqual({ startsAt: now, endsAt: new Date("2027-03-07T22:00:00Z") });
    expect(windowOf(now, "Africa/Cairo", "2027-03-05", null)).toEqual({ startsAt: new Date("2027-03-04T22:00:00Z"), endsAt: null });
    expect(windowOf(now, "Africa/Cairo", "2027-02-28", 1)).toBeNull();
  });

  it("prices an edited order again with its copy, whatever the minimum", () => {
    const copy = { id: "d1", kind: "code" as const, code: "SAVE", name: { en: "", ar: "" }, valueKind: "percent" as const, value: 10, target: "order" as const, productIds: [] };
    expect(amountAgain(copy, lines, 1000)).toBe(100);
  });
});

describe("offerLine", () => {
  const money = (amount: number, language: "en" | "ar") => (language === "ar" ? `${String(amount / 100)} ج.م.` : `EGP ${String(amount / 100)}`);

  it("says what a discount takes off, from its own facts", () => {
    expect(offerLine({ valueKind: "percent", value: 20, code: null, minimumSubtotal: null }, "en", money)).toBe("20% off");
    expect(offerLine({ valueKind: "fixed", value: 5000, code: null, minimumSubtotal: null }, "en", money)).toBe("EGP 50 off");
  });

  it("adds the smallest order and the code, in that order", () => {
    expect(offerLine({ valueKind: "percent", value: 15, code: "EID15", minimumSubtotal: 50000 }, "en", money)).toBe("15% off on orders over EGP 500 with code EID15");
    expect(offerLine({ valueKind: "percent", value: 15, code: "EID15", minimumSubtotal: 0 }, "en", money)).toBe("15% off with code EID15");
  });

  it("writes Egyptian Arabic, with the code as it is typed", () => {
    const line = offerLine({ valueKind: "percent", value: 20, code: "WINTER", minimumSubtotal: 30000 }, "ar", money);
    expect(line.startsWith("خصم ")).toBe(true);
    expect(line).toContain("٢٠");
    expect(line).toContain("على الطلبات فوق 300 ج.م.");
    expect(line.endsWith("بكود WINTER")).toBe(true);
    expect(offerLine({ valueKind: "fixed", value: 5000, code: null, minimumSubtotal: null }, "ar", money)).toBe("خصم 50 ج.م.");
  });
});
