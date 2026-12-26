import { monthlyAfterRenewal, monthlyAfterReset, nextResetAfter, packTakenBack, spend } from "./credit-rules";

const at = (iso: string) => new Date(iso);

describe("nextResetAfter", () => {
  it("falls on the anchor's day of the next month, at the anchor's time", () => {
    expect(nextResetAfter(at("2026-01-10T08:30:00Z"), at("2026-01-10T08:30:00Z"))).toEqual(at("2026-02-10T08:30:00Z"));
    expect(nextResetAfter(at("2026-01-10T08:30:00Z"), at("2026-03-02T00:00:00Z"))).toEqual(at("2026-03-10T08:30:00Z"));
  });

  it("uses the last day in shorter months, then the anchor's day again", () => {
    const anchor = at("2026-01-31T12:00:00Z");
    const feb = nextResetAfter(anchor, anchor);
    expect(feb).toEqual(at("2026-02-28T12:00:00Z"));
    expect(nextResetAfter(anchor, feb)).toEqual(at("2026-03-31T12:00:00Z"));
    expect(nextResetAfter(anchor, at("2026-04-15T00:00:00Z"))).toEqual(at("2026-04-30T12:00:00Z"));
  });

  it("crosses the year", () => {
    expect(nextResetAfter(at("2026-03-05T00:00:00Z"), at("2026-12-20T00:00:00Z"))).toEqual(at("2027-01-05T00:00:00Z"));
  });
});

describe("monthlyAfterReset", () => {
  it("sets the balance to the allowance: never adds to what is left", () => {
    expect(monthlyAfterReset(500, 120, null)).toEqual({ monthly: 500, carried: 0 });
    expect(monthlyAfterReset(500, 120, { enabled: false, cap: 300 })).toEqual({ monthly: 500, carried: 0 });
  });

  it("carries what is left, at most the cap", () => {
    expect(monthlyAfterReset(500, 120, { enabled: true, cap: 300 })).toEqual({ monthly: 620, carried: 120 });
    expect(monthlyAfterReset(500, 450, { enabled: true, cap: 300 })).toEqual({ monthly: 800, carried: 300 });
  });

  it("keeps no monthly count when unlimited", () => {
    expect(monthlyAfterReset(null, 40, { enabled: true, cap: 10 })).toEqual({ monthly: 0, carried: 0 });
  });
});

describe("monthlyAfterRenewal", () => {
  it("brings a month granted under the period before to the new period's allowance, keeping what was carried and spent", () => {
    // 500 granted with 50 carried, 100 spent; the new period has 1,500.
    expect(monthlyAfterRenewal(450, 500, 1_500)).toBe(1_450);
    expect(monthlyAfterRenewal(1_400, 1_500, 500)).toBe(400);
  });

  it("never goes below zero, and unlimited keeps no count", () => {
    expect(monthlyAfterRenewal(100, 1_500, 500)).toBe(0);
    expect(monthlyAfterRenewal(400, 500, null)).toBe(0);
    expect(monthlyAfterRenewal(0, null, 500)).toBe(500);
  });
});

describe("spend", () => {
  it("takes the monthly balance first, then packs", () => {
    expect(spend({ monthly: 2, packs: 10 }, 1, false)).toEqual({ monthly: 1, packs: 10, fromMonthly: 1, fromPacks: 0 });
    expect(spend({ monthly: 1, packs: 10 }, 3, false)).toEqual({ monthly: 0, packs: 8, fromMonthly: 1, fromPacks: 2 });
  });

  it("refuses when both together are short, taking nothing", () => {
    expect(spend({ monthly: 1, packs: 1 }, 3, false)).toBeNull();
    expect(spend({ monthly: 0, packs: 0 }, 1, false)).toBeNull();
  });

  it("takes nothing while monthly credits are unlimited", () => {
    expect(spend({ monthly: 0, packs: 5 }, 1, true)).toEqual({ monthly: 0, packs: 5, fromMonthly: 0, fromPacks: 0 });
  });
});

describe("packTakenBack", () => {
  it("takes back what is left of a refunded pack, never more than the balance", () => {
    expect(packTakenBack(800, 500)).toBe(500);
    expect(packTakenBack(200, 500)).toBe(200);
  });
});
