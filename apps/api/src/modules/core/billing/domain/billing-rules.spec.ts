import type { SubscriptionStatus } from "@/generated/prisma/enums";
import { canMove, paidAheadDates, periodEnd, periodUsed, receiptNumber, refundable, reminderDue, sameTerms, type Transition, TRANSITIONS } from "./billing-rules";

const ALL: SubscriptionStatus[] = ["pending_payment", "active", "past_due", "canceled"];

describe("subscription transitions", () => {
  // Each transition: the states it accepts, and every other state refused.
  const cases: [Transition, SubscriptionStatus[]][] = [
    ["activate", ["pending_payment"]],
    ["firstPaymentFailed", ["pending_payment"]],
    ["renew", ["active", "past_due"]],
    ["renewalUnpaid", ["active"]],
    ["endAtPeriodEnd", ["active"]],
    ["cancelNow", ["pending_payment", "active", "past_due"]],
    ["scheduleChange", ["active"]],
    ["cancelAtPeriodEnd", ["active"]],
    ["resume", ["active"]],
  ];

  it.each(cases)("%s accepts only %j", (transition, accepted) => {
    for (const status of ALL) expect(canMove(transition, status)).toBe(accepted.includes(status));
  });

  it("covers every transition, and nothing leaves canceled", () => {
    expect(cases.map(([name]) => name).sort()).toEqual(Object.keys(TRANSITIONS).sort());
    for (const [name] of cases) expect(canMove(name, "canceled")).toBe(false);
  });
});

describe("paidAheadDates", () => {
  it("follows the current period, for the paid period's length, and is nothing without one", () => {
    const end = new Date("2027-01-20T10:00:00Z");
    expect(paidAheadDates(end, "month_3")).toEqual({ startsAt: end, endsAt: new Date("2027-04-20T10:00:00Z") });
    expect(paidAheadDates(null, "month_1")).toBeNull();
  });
});

describe("periodEnd", () => {
  it("adds whole months at the same time of day", () => {
    expect(periodEnd(new Date("2026-01-05T09:30:00Z"), "month_1").toISOString()).toBe("2026-02-05T09:30:00.000Z");
    expect(periodEnd(new Date("2026-01-05T09:30:00Z"), "month_12").toISOString()).toBe("2027-01-05T09:30:00.000Z");
    expect(periodEnd(new Date("2026-11-15T00:00:00Z"), "month_3").toISOString()).toBe("2027-02-15T00:00:00.000Z");
  });

  it("uses the month's last day when it is shorter", () => {
    expect(periodEnd(new Date("2026-01-31T12:00:00Z"), "month_1").toISOString()).toBe("2026-02-28T12:00:00.000Z");
    expect(periodEnd(new Date("2027-12-31T12:00:00Z"), "month_6").toISOString()).toBe("2028-06-30T12:00:00.000Z");
    expect(periodEnd(new Date("2028-01-31T00:00:00Z"), "month_1").toISOString()).toBe("2028-02-29T00:00:00.000Z");
  });
});

describe("reminderDue", () => {
  const endsAt = new Date("2026-03-10T00:00:00Z");
  const at = (iso: string) => new Date(iso);
  it("reminds 7 days and then 1 day before the end, once each", () => {
    expect(reminderDue(endsAt, at("2026-03-02T23:59:59Z"), 0)).toBeNull();
    expect(reminderDue(endsAt, at("2026-03-03T00:00:00Z"), 0)).toBe(0);
    expect(reminderDue(endsAt, at("2026-03-05T00:00:00Z"), 1)).toBeNull();
    expect(reminderDue(endsAt, at("2026-03-09T00:00:00Z"), 1)).toBe(1);
    expect(reminderDue(endsAt, at("2026-03-09T12:00:00Z"), 2)).toBeNull();
  });

  it("sends only the last one when the job runs late, and none once the period ended", () => {
    expect(reminderDue(endsAt, at("2026-03-09T06:00:00Z"), 0)).toBe(1);
    expect(reminderDue(endsAt, endsAt, 0)).toBeNull();
  });
});

describe("money and receipts", () => {
  it("numbers receipts per year", () => {
    expect(receiptNumber(2026, 7)).toBe("2026-000007");
  });

  it("refunds at most what is left", () => {
    expect(refundable(1_000, [])).toBe(1_000);
    expect(refundable(1_000, [300, 200])).toBe(500);
    expect(refundable(1_000, [1_000, 5])).toBe(0);
  });

  it("measures how much of a period has passed", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    const end = new Date("2026-01-11T00:00:00Z");
    expect(periodUsed(start, end, new Date("2026-01-06T00:00:00Z"))).toBe(0.5);
    expect(periodUsed(start, end, new Date("2025-12-01T00:00:00Z"))).toBe(0);
    expect(periodUsed(start, end, new Date("2026-02-01T00:00:00Z"))).toBe(1);
  });

  it("compares terms whatever the order of keys", () => {
    const base = { amount: 100, currency: "EGP" as const, limits: { users: { max: 3 }, workspaces: { unlimited: true } }, rolloverEnabled: false, rolloverCap: null };
    expect(sameTerms(base, { ...base, limits: { workspaces: { unlimited: true }, users: { max: 3 } } })).toBe(true);
    expect(sameTerms(base, { ...base, amount: 200 })).toBe(false);
    expect(sameTerms(base, { ...base, limits: { users: { max: 4 }, workspaces: { unlimited: true } } })).toBe(false);
  });
});
