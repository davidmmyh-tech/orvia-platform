import { describe, expect, it } from "vitest";
import { dayKey, instantOf, monthOf, partsOf, rangeOf, shiftMonth, weeksOf, weekStartOf } from "./calendar-rules";

describe("calendar rules", () => {
  it("starts the week on Saturday in Arabic and on Monday otherwise", () => {
    expect(weekStartOf("ar")).toBe(6);
    expect(weekStartOf("en")).toBe(1);
  });

  it("shows a month as whole weeks, filled from the months beside it", () => {
    // January 2027 starts on a Friday.
    const weeks = weeksOf({ year: 2027, month: 0 }, 1);
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(dayKey(weeks[0]![0]!)).toBe("2026-12-28");
    expect(dayKey(weeks.at(-1)![6]!)).toBe("2027-01-31");
    // The same month from Saturday.
    const arabic = weeksOf({ year: 2027, month: 0 }, 6);
    expect(dayKey(arabic[0]![0]!)).toBe("2026-12-26");
    expect(arabic).toHaveLength(6);
    expect(dayKey(arabic.at(-1)![6]!)).toBe("2027-02-05");
  });

  it("asks for the days shown, to the day after the last, within what the API takes", () => {
    const { from, to } = rangeOf({ year: 2027, month: 0 }, 6);
    expect(dayKey(new Date(from))).toBe("2026-12-26");
    expect(dayKey(new Date(to))).toBe("2027-02-06");
    expect((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000).toBeLessThanOrEqual(62);
  });

  it("turns the month, over a year's end", () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
    expect(monthOf(new Date(2027, 4, 9))).toEqual({ year: 2027, month: 4 });
  });

  it("reads an instant as the person's day and time, and back; no day is no instant", () => {
    const instant = new Date(2027, 0, 15, 9, 30).toISOString();
    expect(partsOf(instant)).toEqual({ day: "2027-01-15", time: "09:30" });
    expect(instantOf("2027-01-15", "09:30")).toBe(instant);
    expect(instantOf("2027-01-15", "")).toBe(new Date(2027, 0, 15, 9, 0).toISOString());
  });
});
