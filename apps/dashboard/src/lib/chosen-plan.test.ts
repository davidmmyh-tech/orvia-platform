import { describe, expect, it } from "vitest";
import { chosenPlanSearch, readChosenPlan } from "./chosen-plan";

describe("readChosenPlan", () => {
  it("reads a package key and a period, and nothing when either is missing or malformed", () => {
    expect(readChosenPlan({ plan: "starter", period: "month_3" })).toEqual({
      packageKey: "starter",
      period: "month_3",
    });
    expect(readChosenPlan({ plan: "starter" })).toBeUndefined();
    expect(readChosenPlan({ period: "month_1" })).toBeUndefined();
    expect(readChosenPlan({ plan: "Not A Key", period: "month_1" })).toBeUndefined();
    expect(readChosenPlan({ plan: "starter", period: "month_2" })).toBeUndefined();
    expect(readChosenPlan({ plan: 7, period: "month_1" })).toBeUndefined();
  });

  it("writes it back as the same search", () => {
    expect(chosenPlanSearch({ packageKey: "starter", period: "month_12" })).toEqual({
      plan: "starter",
      period: "month_12",
    });
    expect(chosenPlanSearch(undefined)).toEqual({});
  });
});
