import { daysOf, dayOf, periodOf, shareOf, startOf, storeTimeZone } from "./sales-rules";

describe("a store's days", () => {
  it("counts in the store's country's time zone, UTC where none is listed", () => {
    expect(storeTimeZone("EG")).toBe("Africa/Cairo");
    expect(storeTimeZone("ZZ")).toBe("UTC");
    expect(storeTimeZone(null)).toBe("UTC");
  });

  it("puts a late evening in Cairo on Cairo's day, not UTC's", () => {
    // 23:30 UTC on 1 March is 01:30 on 2 March in Cairo (UTC+2).
    expect(dayOf(new Date("2027-03-01T23:30:00Z"), "Africa/Cairo")).toBe("2027-03-02");
    expect(dayOf(new Date("2027-03-01T23:30:00Z"), "UTC")).toBe("2027-03-01");
    expect(startOf("2027-03-02", "Africa/Cairo").toISOString()).toBe("2027-03-01T22:00:00.000Z");
  });
});

describe("the period a person picks", () => {
  const now = new Date("2027-03-15T10:00:00Z");

  it("is today, so far, beside all of yesterday", () => {
    const period = periodOf("today", now, "UTC")!;
    expect(period.current).toMatchObject({ first: "2027-03-15", last: "2027-03-15" });
    expect(period.current.to).toEqual(now);
    expect(period.previous).toMatchObject({ first: "2027-03-14", last: "2027-03-14" });
    expect(period.previous.to.toISOString()).toBe("2027-03-15T00:00:00.000Z");
  });

  it("is the last 7 days with today, beside the 7 before them", () => {
    const period = periodOf("7d", now, "UTC")!;
    expect(daysOf(period.current)).toHaveLength(7);
    expect(period.current.first).toBe("2027-03-09");
    expect(period.previous).toMatchObject({ first: "2027-03-02", last: "2027-03-08" });
  });

  it("is this month so far, beside as many days before it", () => {
    const period = periodOf("month", now, "UTC")!;
    expect(period.current).toMatchObject({ first: "2027-03-01", last: "2027-03-15" });
    expect(period.previous).toMatchObject({ first: "2027-02-14", last: "2027-02-28" });
  });

  it("takes a range, stops it at today, and refuses one that makes no sense", () => {
    expect(periodOf("range", now, "UTC", { first: "2027-03-10", last: "2027-04-30" })!.current.last).toBe("2027-03-15");
    expect(periodOf("range", now, "UTC", { first: "2027-03-10", last: "2027-03-01" })).toBeNull();
    expect(periodOf("range", now, "UTC", { first: "2025-01-01", last: "2027-03-01" })).toBeNull();
    expect(periodOf("range", now, "UTC", {})).toBeNull();
  });
});

it("gives no share of nothing", () => {
  expect(shareOf(1, 4)).toBe(0.25);
  expect(shareOf(1, 0)).toBeNull();
});
