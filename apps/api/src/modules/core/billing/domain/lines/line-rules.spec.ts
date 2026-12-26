import { creditRefusal, daysLeftCharge, firstLineRefusal, freeSlots, lineRefusal, lineTerms, lineTotal, parseLinePrices, renewalTotal, slotsToRenew, slotUsers, undercut, whoStays } from "./line-rules";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("line rules", () => {
  it("reads stored monthly prices, and a missing or malformed one as not sold", () => {
    expect(parseLinePrices({ workspaces: 19_900, websites: 0 })).toEqual({ workspaces: 19_900, websites: null, aiCredits: null });
    expect(parseLinePrices({ websites: 2.5 }).websites).toBeNull();
    expect(parseLinePrices(null).websites).toBeNull();
  });

  it("charges a whole period as the monthly price times its months", () => {
    expect(lineTotal(500, "month_1")).toBe(500);
    expect(lineTotal(500, "month_12")).toBe(6000);
  });

  describe("the days left", () => {
    const month = { monthlyPrice: 3000, period: "month_1" as const, startsAt: day("2027-01-01"), endsAt: day("2027-01-31") };

    it("charges the share of the period that is left, rounded up", () => {
      expect(daysLeftCharge({ ...month, now: day("2027-01-16") })).toEqual({ amount: 1500, days: 15, ofDays: 30 });
      expect(daysLeftCharge({ ...month, monthlyPrice: 1000, now: day("2027-01-21") })).toEqual({ amount: 334, days: 10, ofDays: 30 });
    });

    it("counts the day of buying whole, so the last day costs one day", () => {
      expect(daysLeftCharge({ ...month, now: new Date("2027-01-30T18:00:00.000Z") })).toEqual({ amount: 100, days: 1, ofDays: 30 });
      expect(daysLeftCharge({ ...month, now: new Date("2027-01-16T09:30:00.000Z") }).days).toBe(15);
    });

    it("never charges more than the whole period", () => {
      expect(daysLeftCharge({ ...month, now: day("2027-01-01") })).toEqual({ amount: 3000, days: 30, ofDays: 30 });
      expect(daysLeftCharge({ ...month, now: day("2026-12-25") }).amount).toBe(3000);
    });

    it("uses the period's months on a long period", () => {
      const year = { monthlyPrice: 1000, period: "month_12" as const, startsAt: day("2027-01-01"), endsAt: day("2028-01-01") };
      expect(daysLeftCharge({ ...year, now: day("2027-07-02") })).toEqual({ amount: 6017, days: 183, ofDays: 365 });
    });
  });

  it("adds every renewing line to the plan in one total", () => {
    expect(renewalTotal(10_000, [], "month_3")).toBe(10_000);
    expect(renewalTotal(10_000, [500, 500, 900], "month_3")).toBe(15_700);
  });

  it("sells a line only on a healthy subscription with a price", () => {
    expect(lineRefusal(null, 500)).toBe("no_subscription");
    expect(lineRefusal({ status: "pending_payment", cancelAtPeriodEnd: false }, 500)).toBe("no_subscription");
    expect(lineRefusal({ status: "past_due", cancelAtPeriodEnd: false }, 500)).toBe("past_due");
    expect(lineRefusal({ status: "active", cancelAtPeriodEnd: true }, 500)).toBe("ending");
    expect(lineRefusal({ status: "active", cancelAtPeriodEnd: false, nextPeriodPaid: true }, 500)).toBe("next_period_paid");
    expect(lineRefusal({ status: "active", cancelAtPeriodEnd: false }, null)).toBe("not_sold");
    expect(lineRefusal({ status: "active", cancelAtPeriodEnd: false }, 500)).toBeNull();
    expect(lineRefusal({ status: "active", cancelAtPeriodEnd: false }, 500, true)).toBe("unlimited");
  });

  it("names who uses each slot: the plan's first, then one per slot, and a slot left over is free", () => {
    expect(slotUsers(["Main", "Second", "Third"], 1, 2)).toEqual(["Second", "Third"]);
    expect(slotUsers(["Main", "Second"], 1, 2)).toEqual(["Second", null]);
    expect(slotUsers(["Main"], 3, 1)).toEqual([null]);
    expect(slotUsers(["Main", "Second"], 0, 0)).toEqual([]);
  });

  describe("who stays", () => {
    const holders = [
      { id: "c", since: day("2027-03-01"), keep: true },
      { id: "a", since: day("2027-01-01"), keep: true },
      { id: "b", since: day("2027-02-01"), keep: true },
    ];

    it("keeps the oldest when there is room for fewer", () => {
      expect(whoStays(holders, 2)).toEqual({ stay: ["a", "b"], leave: ["c"] });
    });

    it("lets go first of what the owner unticked", () => {
      const picked = holders.map((h) => (h.id === "a" ? { ...h, keep: false } : h));
      expect(whoStays(picked, 2)).toEqual({ stay: ["b", "c"], leave: ["a"] });
    });

    it("keeps everyone when there is room, and no one when there is none", () => {
      expect(whoStays(holders, 5).leave).toEqual([]);
      expect(whoStays(holders, null).leave).toEqual([]);
      expect(whoStays(holders, 0).stay).toEqual([]);
    });
  });

  it("counts the slots nobody uses", () => {
    expect(freeSlots(2, 2, 1)).toBe(1);
    expect(freeSlots(2, 3, 1)).toBe(0);
    expect(freeSlots(1, 1, 3)).toBe(1);
    expect(freeSlots(0, 5, 1)).toBe(0);
  });

  describe("the slots a renewal charges", () => {
    it("renews what is used and what is free, when nothing changed", () => {
      expect(slotsToRenew({ ticked: 2, kept: 3, free: 0, covered: 1 })).toBe(2);
      expect(slotsToRenew({ ticked: 2, kept: 2, free: 1, covered: 1 })).toBe(2);
    });

    it("never charges for a line the owner stopped", () => {
      // A workspace let go, and its slot with it.
      expect(slotsToRenew({ ticked: 1, kept: 2, free: 0, covered: 1 })).toBe(1);
      // A free slot stopped.
      expect(slotsToRenew({ ticked: 1, kept: 2, free: 1, covered: 1 })).toBe(1);
      // A smaller package: no more than was ticked, so some are left without a place.
      expect(slotsToRenew({ ticked: 1, kept: 4, free: 0, covered: 1 })).toBe(1);
      expect(slotsToRenew({ ticked: 0, kept: 4, free: 0, covered: 1 })).toBe(0);
    });

    it("drops the slots a bigger package makes unnecessary", () => {
      expect(slotsToRenew({ ticked: 2, kept: 3, free: 0, covered: 2 })).toBe(1);
      expect(slotsToRenew({ ticked: 2, kept: 3, free: 0, covered: 5 })).toBe(0);
    });
  });
});

describe("credit blocks", () => {
  it("are sold only with both a price and a size", () => {
    expect(lineTerms({ linePrices: { aiCredits: 9_900 }, creditBlockSize: 500 })).toMatchObject({ prices: { aiCredits: 9_900 }, creditBlockSize: 500 });
    expect(lineTerms({ linePrices: { workspaces: 19_900, aiCredits: 9_900 }, creditBlockSize: null }).prices).toEqual({ workspaces: 19_900, websites: null, aiCredits: null });
    expect(lineTerms(null)).toEqual({ prices: { workspaces: null, websites: null, aiCredits: null }, creditBlockSize: null });
  });

  it("change only while the next period is neither paid nor being paid", () => {
    const active = { status: "active" as const, cancelAtPeriodEnd: false };
    const open = { unlimited: false, paymentWaiting: false };
    expect(creditRefusal(active, 9_900, open)).toBeNull();
    expect(creditRefusal(null, 9_900, open)).toBe("no_subscription");
    expect(creditRefusal({ ...active, nextPeriodPaid: true }, 9_900, open)).toBe("next_period_paid");
    expect(creditRefusal(active, 9_900, { ...open, paymentWaiting: true })).toBe("next_period_pending");
    expect(creditRefusal(active, null, { ...open, paymentWaiting: true })).toBe("next_period_pending");
    expect(creditRefusal({ ...active, cancelAtPeriodEnd: true }, 9_900, open)).toBe("ending");
    expect(creditRefusal(active, null, open)).toBe("not_sold");
    expect(creditRefusal(active, 9_900, { ...open, unlimited: true })).toBe("unlimited");
  });

  it("undercut the next package when the fewest that reach its credits cost less than it", () => {
    const small = { credits: 500, amount: 34_900 };
    const next = { credits: 1_400, amount: 69_900 };
    // Two blocks of 500 reach 1,500: 34,900 + 19,800.
    expect(undercut(small, next, { credits: 500, monthlyPrice: 9_900 }, "month_1")).toEqual({ blocks: 2, amount: 54_700 });
    // The same price is not cheaper, and a period counts its months.
    expect(undercut(small, next, { credits: 500, monthlyPrice: 17_500 }, "month_1")).toBeNull();
    expect(undercut({ ...small, amount: 349_000 }, { ...next, amount: 599_000 }, { credits: 500, monthlyPrice: 9_900 }, "month_12")).toEqual({ blocks: 2, amount: 586_600 });
    // More blocks than a plan may have reach nothing.
    expect(undercut(small, next, { credits: 1, monthlyPrice: 1 }, "month_1")).toBeNull();
    expect(undercut(next, small, { credits: 500, monthlyPrice: 1 }, "month_1")).toBeNull();
  });
});

describe("firstLineRefusal", () => {
  it("says why a first purchase cannot include a line: nothing to add to first, then no price", () => {
    expect(firstLineRefusal(19_900, false)).toBeNull();
    expect(firstLineRefusal(null, false)).toBe("not_sold");
    expect(firstLineRefusal(19_900, true)).toBe("unlimited");
    expect(firstLineRefusal(null, true)).toBe("unlimited");
  });
});
