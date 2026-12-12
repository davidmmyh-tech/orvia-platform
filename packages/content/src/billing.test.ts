import { describe, expect, it } from "vitest";
import { formatMoney, periodDiscount, regionForCountry, type PriceCell } from "./billing";
import { publicPackagesSchema } from "./schemas";
import { localPackages } from "./packages";

const prices: PriceCell[] = [
  { region: "global", period: "month_1", amount: 10_000 },
  { region: "global", period: "month_3", amount: 27_000 },
  { region: "global", period: "month_6", amount: 60_000 },
  { region: "global", period: "month_12", amount: 100_000 },
  { region: "egypt", period: "month_12", amount: 500_000 },
];

describe("periodDiscount", () => {
  it("compares a longer period with the same months at the 1-month price", () => {
    expect(periodDiscount(prices, "global", "month_3")).toEqual({ saving: 3_000, percent: 10 });
    expect(periodDiscount(prices, "global", "month_12")).toEqual({ saving: 20_000, percent: 16 });
  });

  it("rounds down, so a saving is never overstated", () => {
    // 20,000 of 120,000 is 16.67%.
    expect(periodDiscount(prices, "global", "month_12")?.percent).toBe(16);
  });

  it("shows nothing without a saving, for the 1-month period, or without a 1-month price in that region", () => {
    expect(periodDiscount(prices, "global", "month_6")).toBeNull();
    expect(periodDiscount(prices, "global", "month_1")).toBeNull();
    expect(periodDiscount(prices, "egypt", "month_12")).toBeNull();
  });

  it("never compares regions", () => {
    expect(periodDiscount([{ region: "egypt", period: "month_1", amount: 1 }, { region: "global", period: "month_3", amount: 1 }], "global", "month_3")).toBeNull();
  });

  it("shows nothing under 1%", () => {
    expect(periodDiscount([{ region: "global", period: "month_1", amount: 10_000 }, { region: "global", period: "month_12", amount: 119_900 }], "global", "month_12")).toBeNull();
  });
});

describe("billing helpers", () => {
  it("picks the region from the country: Egypt or global", () => {
    expect(regionForCountry("EG")).toBe("egypt");
    expect(regionForCountry("eg")).toBe("egypt");
    expect(regionForCountry("US")).toBe("global");
    expect(regionForCountry("XX")).toBe("global");
    expect(regionForCountry(null)).toBe("global");
  });

  it("formats the smallest unit as money, without decimals for whole amounts", () => {
    expect(formatMoney(4_900, "USD", "en")).toBe("$49");
    expect(formatMoney(4_950, "USD", "en")).toBe("$49.50");
  });

  it("isolates the currency in Arabic, so right-to-left text keeps US$ whole", () => {
    expect(formatMoney(34_900, "USD", "ar")).toBe("\u200f349\u00a0\u2068US$\u2069");
    expect(formatMoney(150_000, "EGP", "ar")).toMatch(/^\u200f1,500\u00a0\u2068ج\.م\.\u2069\u200f?$/);
  });

  it("has placeholder packages priced in both regions", () => {
    expect(publicPackagesSchema.safeParse(localPackages).success).toBe(true);
    for (const pkg of localPackages.packages) {
      expect(new Set(pkg.prices.map((p) => p.region))).toEqual(new Set(["egypt", "global"]));
    }
  });
});
