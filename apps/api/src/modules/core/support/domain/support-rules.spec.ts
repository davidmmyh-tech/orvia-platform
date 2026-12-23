import { filterWhere, mayNotice, median, noReplyBefore, pageOf } from "./support-rules";

describe("support rules", () => {
  it("says which conversations each of the staff inbox's lists holds", () => {
    expect(filterWhere("unassigned", "s1")).toEqual({ status: "waiting_on_staff", staffId: null });
    expect(filterWhere("mine", "s1")).toEqual({ status: { not: "closed" }, staffId: "s1" });
    expect(filterWhere("waiting_on_merchant", "s1")).toEqual({ status: "waiting_on_merchant" });
    expect(filterWhere("closed", "s1")).toEqual({ status: "closed" });
  });

  it("closes after 7 days without a reply, and emails at most once an hour", () => {
    const now = new Date("2026-12-22T12:00:00.000Z");
    expect(noReplyBefore(now).toISOString()).toBe("2026-12-15T12:00:00.000Z");
    expect(mayNotice(null, now)).toBe(true);
    expect(mayNotice(new Date("2026-12-22T11:30:00.000Z"), now)).toBe(false);
    expect(mayNotice(new Date("2026-12-22T11:00:00.000Z"), now)).toBe(true);
  });

  it("takes a median, and keeps only a page's path", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(pageOf("/w/1/orders?status=new#token=secret")).toBe("/w/1/orders");
    expect(pageOf("https://elsewhere.test/")).toBeNull();
    expect(pageOf(undefined)).toBeNull();
  });
});
