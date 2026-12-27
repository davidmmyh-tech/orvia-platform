import { describe, expect, it } from "vitest";
import { formatMoney, periodDiscount, type PriceCell } from "./billing";
import { publicPackagesSchema } from "./schemas";
import { localPackages } from "./packages";
import { amountOf, countForm, groupCreditBlocks, keepAfter, packageFacts } from "./billing";

const prices: PriceCell[] = [
  { period: "month_1", amount: 10_000 },
  { period: "month_3", amount: 27_000 },
  { period: "month_6", amount: 60_000 },
  { period: "month_12", amount: 100_000 },
];

describe("periodDiscount", () => {
  it("compares a longer period with the same months at the 1-month price", () => {
    expect(periodDiscount(prices, "month_3")).toEqual({ saving: 3_000, percent: 10 });
    expect(periodDiscount(prices, "month_12")).toEqual({ saving: 20_000, percent: 16 });
  });

  it("rounds down, so a saving is never overstated", () => {
    // 20,000 of 120,000 is 16.67%.
    expect(periodDiscount(prices, "month_12")?.percent).toBe(16);
  });

  it("shows nothing without a saving, for the 1-month period, or without a 1-month price", () => {
    expect(periodDiscount(prices, "month_6")).toBeNull();
    expect(periodDiscount(prices, "month_1")).toBeNull();
    expect(periodDiscount([{ period: "month_12", amount: 500_000 }], "month_12")).toBeNull();
  });

  it("shows nothing under 1%", () => {
    expect(periodDiscount([{ period: "month_1", amount: 10_000 }, { period: "month_12", amount: 119_900 }], "month_12")).toBeNull();
  });
});

describe("billing helpers", () => {
  it("formats the smallest unit as money, without decimals for whole amounts", () => {
    expect(formatMoney(150_000, "EGP", "en")).toBe("EGP\u00a01,500");
    expect(formatMoney(4_950, "EGP", "en")).toBe("EGP\u00a049.50");
  });

  it("isolates the currency in Arabic, so right-to-left text keeps it whole", () => {
    expect(formatMoney(150_000, "EGP", "ar")).toMatch(/^\u200f1,500\u00a0\u2068ج\.م\.\u2069\u200f?$/);
  });

  it("has placeholder packages priced in EGP", () => {
    expect(publicPackagesSchema.safeParse(localPackages).success).toBe(true);
    for (const pkg of localPackages.packages) {
      expect(pkg.prices.length).toBeGreaterThan(0);
      for (const price of pkg.prices) expect(price.currency).toBe("EGP");
    }
  });
});

describe("packageFacts", () => {
  const options = {
    includesMarketing: true,
    websitesCovered: 2,
    includesOwnDomain: true,
    customDesigns: 1,
    limits: { users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } },
    rollover: { enabled: true, cap: 200 },
  };

  it("reads a bill's credit blocks as one line, and leaves the rest as they are", () => {
    const line = (feature: string | null, amount: number, credits: number | null = null) => ({ feature, amount, credits });
    const lines = [line(null, 34_900), line("workspaces", 9_900), line("workspaces", 9_900), line("aiCredits", 4_900, 500), line("aiCredits", 5_900, 600)];
    const grouped = groupCreditBlocks(lines);
    expect(grouped.map((each) => [each.feature, each.amount, each.credits, each.blocks])).toEqual([
      [null, 34_900, null, null],
      ["workspaces", 9_900, null, null],
      ["workspaces", 9_900, null, null],
      ["aiCredits", 10_800, 1_100, 2],
    ]);
    // Grouping changes no total.
    expect(grouped.reduce((sum, each) => sum + each.amount, 0)).toBe(lines.reduce((sum, each) => sum + each.amount, 0));
    expect(groupCreditBlocks([])).toEqual([]);
  });

  it("lists every option a package has, in order", () => {
    expect(packageFacts(options)).toEqual([
      { kind: "marketing" },
      { kind: "websites", count: 2 },
      { kind: "ownDomain" },
      { kind: "customDesigns", count: 1 },
      { kind: "users", max: 3 },
      { kind: "workspaces", max: null },
      { kind: "aiCredits", max: 500 },
      { kind: "rollover", cap: 200 },
      { kind: "storageMb", max: 1024 },
    ]);
  });

  it("leaves out a switch that is off and a count of 0, and keeps every limit", () => {
    const facts = packageFacts({ ...options, includesMarketing: false, websitesCovered: 0, includesOwnDomain: false, customDesigns: 0, rollover: { enabled: false, cap: null } });
    expect(facts.map((fact) => fact.kind)).toEqual(["users", "workspaces", "aiCredits", "storageMb"]);
  });
});

describe("countForm", () => {
  it("is one or other in English", () => {
    expect([0, 1, 2, 5, 11, 100].map((count) => countForm("en", count))).toEqual(["other", "one", "other", "other", "other", "other"]);
  });

  it("is one, two, a few, or the rest in Arabic", () => {
    expect([0, 1, 2, 3, 10, 11, 99, 100, 103].map((count) => countForm("ar", count))).toEqual(["other", "one", "two", "few", "few", "other", "other", "other", "few"]);
  });
});

describe("a quote", () => {
  it("adds up its lines of one kind", () => {
    const lines = [{ feature: "aiCredits", amount: 100 }, { feature: "workspaces", amount: 7 }, { feature: "aiCredits", amount: 100 }];
    expect(amountOf(lines, "aiCredits")).toBe(200);
    expect(amountOf([], "workspaces")).toBe(0);
  });

  it("gives the workspaces to keep from who stays, with the ticked one added or taken out", () => {
    const quote = { workspaces: [{ id: "w1", stays: true }, { id: "w2", stays: false }] };
    expect(keepAfter(quote, "w2", true)).toEqual(["w1", "w2"]);
    expect(keepAfter(quote, "w1", false)).toEqual([]);
  });
});
