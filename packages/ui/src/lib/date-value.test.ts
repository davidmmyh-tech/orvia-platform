import { describe, expect, it } from "vitest";
import { isTimeValue, parseDateValue, toDateValue } from "./date-value";

describe("date values", () => {
  it("round-trips a calendar day without a time zone shift", () => {
    expect(toDateValue(parseDateValue("2026-02-28")!)).toBe("2026-02-28");
  });

  it("refuses days that do not exist and other shapes", () => {
    expect(parseDateValue("2026-02-30")).toBeUndefined();
    expect(parseDateValue("28/02/2026")).toBeUndefined();
    expect(parseDateValue("")).toBeUndefined();
  });

  it("accepts 24-hour times only", () => {
    expect(isTimeValue("09:30")).toBe(true);
    expect(isTimeValue("24:00")).toBe(false);
    expect(isTimeValue("9:30")).toBe(false);
  });
});
