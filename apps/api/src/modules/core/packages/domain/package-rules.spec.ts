import { localPackages } from "@orvistra/content";
import { changedPrices, contentProblems, emptyCard, emptyLimits, missingForPublish, newlyMissing, packageKind, type PackageContent, pricingTextProblems, sortPrices, storedLimits, toStoredLimit } from "./package-rules";

const ready = (): PackageContent => ({
  name: { en: "Test", ar: "اختبار" },
  description: { en: "A test package.", ar: "باقة اختبار." },
  limits: { users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 100 }, storageMb: { unlimited: false, max: 1_024 } },
  rollover: { enabled: false, cap: null },
  websitesCovered: 0,
  includesMarketing: true,
  prices: [
    { region: "egypt", period: "month_1", amount: 100_000 },
    { region: "global", period: "month_12", amount: 50_000 },
  ],
  card: { features: [{ en: "One feature", ar: "ميزة" }], cta: { en: "Start", ar: "ابدأ" }, highlighted: false },
});

describe("package rules", () => {
  it("names a package by what it includes", () => {
    expect(packageKind({ includesMarketing: true, websitesCovered: 0 })).toBe("marketing");
    expect(packageKind({ includesMarketing: false, websitesCovered: 2 })).toBe("website");
    expect(packageKind({ includesMarketing: true, websitesCovered: 1 })).toBe("bundle");
    expect(packageKind({ includesMarketing: false, websitesCovered: 0 })).toBe("none");
  });

  it("is ready to publish with names in both languages, every limit and a price in each region", () => {
    expect(missingForPublish(ready())).toEqual([]);
  });

  it("will not publish a package that includes neither marketing nor a website", () => {
    expect(missingForPublish({ ...ready(), includesMarketing: false, websitesCovered: 0 })).toEqual(["kind"]);
    expect(missingForPublish({ ...ready(), includesMarketing: false, websitesCovered: 1 })).toEqual([]);
  });

  it("lists what publishing still needs", () => {
    const content = { ...ready(), name: { en: "Test", ar: " " }, limits: emptyLimits(), prices: [{ region: "egypt" as const, period: "month_1" as const, amount: 1 }] };
    expect(missingForPublish(content)).toEqual(["name.ar", "limits.users", "limits.workspaces", "limits.aiCredits", "limits.storageMb", "prices.global"]);
  });

  it("needs the landing card: a feature, every feature and the button in both languages", () => {
    expect(missingForPublish({ ...ready(), card: emptyCard() })).toEqual(["card.features", "card.cta.en", "card.cta.ar"]);
    const card = { ...ready().card, features: [{ en: "Fine", ar: "" }] };
    expect(missingForPublish({ ...ready(), card })).toEqual(["card.features.0.ar"]);
  });

  it("lets an active package without a card save other parts, but never lose what it had", () => {
    const noCard = { ...ready(), card: emptyCard() };
    expect(newlyMissing(noCard, { ...noCard, name: { en: "New", ar: "جديد" } })).toEqual([]);
    expect(newlyMissing(ready(), { ...ready(), prices: [ready().prices[0]!] })).toEqual(["prices.global"]);
  });

  it("accepts the pricing section's text only complete", () => {
    expect(pricingTextProblems(localPackages.text).problems).toEqual([]);
    const text = { ...localPackages.text!, badge: { en: "Popular", ar: " " }, extra: 1 };
    expect(pricingTextProblems(text).problems).toEqual([{ field: "extra", rule: "unknownField" }]);
    expect(pricingTextProblems({ ...localPackages.text!, badge: { en: "Popular", ar: " " } }).problems).toEqual([{ field: "badge.ar", rule: "required" }]);
  });

  it("stores unlimited as a flag, never as a number", () => {
    expect(toStoredLimit({ unlimited: true, max: 5 })).toEqual({ unlimited: true });
    expect(toStoredLimit({ unlimited: false, max: 5 })).toEqual({ unlimited: false, max: 5 });
    expect(toStoredLimit(null)).toBeNull();
  });

  it("refuses rollover without a cap, or with unlimited credits", () => {
    expect(contentProblems({ ...ready(), rollover: { enabled: true, cap: null } })).toEqual([{ field: "rollover.cap", rule: "invalid" }]);
    const unlimited = { ...ready(), limits: { ...ready().limits, aiCredits: { unlimited: true as const } }, rollover: { enabled: true, cap: 10 } };
    expect(contentProblems(unlimited)).toEqual([{ field: "rollover.enabled", rule: "invalid" }]);
    expect(contentProblems({ ...ready(), rollover: { enabled: true, cap: 10 } })).toEqual([]);
  });

  it("refuses a cell priced twice", () => {
    const prices = [...ready().prices, { region: "egypt" as const, period: "month_1" as const, amount: 2 }];
    expect(contentProblems({ ...ready(), prices })).toEqual([{ field: "prices.2", rule: "duplicate" }]);
  });

  it("records only the cells that changed", () => {
    const before = ready().prices;
    const after = [{ region: "egypt" as const, period: "month_1" as const, amount: 120_000 }, before[1]!, { region: "global" as const, period: "month_1" as const, amount: 5_000 }];
    expect(changedPrices(before, after)).toEqual({
      before: { "egypt.month_1": 100_000, "global.month_1": null },
      after: { "egypt.month_1": 120_000, "global.month_1": 5_000 },
    });
  });

  it("orders prices by region, then period", () => {
    const sorted = sortPrices([
      { region: "global", period: "month_1", amount: 1 },
      { region: "egypt", period: "month_12", amount: 1 },
      { region: "egypt", period: "month_1", amount: 1 },
    ]);
    expect(sorted.map((p) => `${p.region}.${p.period}`)).toEqual(["egypt.month_1", "egypt.month_12", "global.month_1"]);
  });

  it("a version saved before a limit existed reads that limit as not set", () => {
    const old = { users: { unlimited: true }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 10 } };
    expect(storedLimits(old)).toEqual({ ...old, storageMb: null });
    expect(storedLimits(ready().limits)).toEqual(ready().limits);
    expect(storedLimits(null)).toEqual(emptyLimits());
  });
});
