import { describe, expect, it } from "vitest";
import { changeOf, rangeOk } from "./period-view";

describe("a number beside the period before", () => {
  it("says up or down by how much, new from nothing, the same, or nothing to compare", () => {
    expect(changeOf(150, 100)).toEqual({ kind: "up", share: 0.5 });
    expect(changeOf(50, 100)).toEqual({ kind: "down", share: 0.5 });
    expect(changeOf(10, 0)).toEqual({ kind: "new" });
    expect(changeOf(7, 7)).toEqual({ kind: "same" });
    expect(changeOf(0, 0)).toBeNull();
    expect(changeOf(null, 4)).toBeNull();
  });
});

describe("a range of days", () => {
  it("takes a start before the end, up to a year", () => {
    expect(rangeOk("2027-03-01", "2027-03-31")).toBe(true);
    expect(rangeOk("2027-03-31", "2027-03-01")).toBe(false);
    expect(rangeOk("2026-01-01", "2027-03-01")).toBe(false);
    expect(rangeOk("", "2027-03-01")).toBe(false);
  });
});
