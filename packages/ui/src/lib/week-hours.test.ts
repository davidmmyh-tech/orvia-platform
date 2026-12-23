import { describe, expect, it } from "vitest";
import { dayProblem, nextSpan, spansText, WEEK, weekdayName, weekProblem, type WeekDays } from "./week-hours";

const EMPTY: WeekDays = { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };

describe("week hours", () => {
  it("names a day's problem, and the week's first", () => {
    expect(dayProblem([{ from: "10:00", to: "18:00" }])).toBeNull();
    expect(dayProblem([{ from: "18:00", to: "10:00" }])).toBe("ends_before_start");
    expect(dayProblem([{ from: "09:00", to: "14:00" }, { from: "13:00", to: "20:00" }])).toBe("overlap");
    expect(dayProblem([{ from: "09:00", to: "13:00" }, { from: "15:00", to: "20:00" }])).toBeNull();
    expect(weekProblem(EMPTY)).toBeNull();
    expect(weekProblem({ ...EMPTY, "2": [{ from: "18:00", to: "10:00" }] })).toEqual({ day: "2", problem: "ends_before_start" });
  });

  it("starts the week on Saturday, names days in the reader's language, and writes a day's hours", () => {
    expect(WEEK[0]).toBe("6");
    expect(weekdayName("0", "en")).toBe("Sunday");
    expect(weekdayName("5", "ar-EG")).toBe("الجمعة");
    expect(spansText([{ from: "10:00", to: "14:00" }, { from: "16:00", to: "20:00" }])).toBe("10:00 – 14:00, 16:00 – 20:00");
    expect(spansText([])).toBeNull();
    expect(nextSpan({ from: "10:00", to: "14:00" })).toEqual({ from: "15:00", to: "16:00" });
  });
});
