import { describe, expect, it } from "vitest";
import { type ChosenPlan, chosenPlanSearch, readChosenPlan } from "./chosen-plan";

describe("readChosenPlan", () => {
  it("reads a package key and a period, and nothing when either is missing or malformed", () => {
    expect(readChosenPlan({ plan: "starter", period: "month_3" })).toEqual({
      packageKey: "starter",
      period: "month_3",
      workspaces: 0,
      websites: 0,
      creditBlocks: 0,
    });
    expect(readChosenPlan({ plan: "starter" })).toBeUndefined();
    expect(readChosenPlan({ period: "month_1" })).toBeUndefined();
    expect(readChosenPlan({ plan: "Not A Key", period: "month_1" })).toBeUndefined();
    expect(readChosenPlan({ plan: "starter", period: "month_2" })).toBeUndefined();
    expect(readChosenPlan({ plan: 7, period: "month_1" })).toBeUndefined();
  });

  it("reads the extras as whole numbers in range; a tampered one is none, and a price is never read", () => {
    const read = (workspaces: unknown, websites: unknown, blocks: unknown) => {
      const search = { plan: "starter", period: "month_1", workspaces, websites, blocks, price: 1 };
      const plan = readChosenPlan(search)!;
      expect(Object.keys(plan)).toEqual(["packageKey", "period", "workspaces", "websites", "creditBlocks"]);
      return [plan.workspaces, plan.websites, plan.creditBlocks];
    };
    expect(read(2, "3", 4)).toEqual([2, 3, 4]);
    expect(read(50, 50, 50)).toEqual([50, 50, 50]);
    for (const wrong of [51, -1, 1.5, "1e1", "-2", "999999", "x", null, [2], { n: 2 }, Number.NaN])
      expect(read(wrong, wrong, wrong)).toEqual([0, 0, 0]);
  });

  it("writes it back as the same search, with only the extras chosen", () => {
    const chosen = { packageKey: "starter", period: "month_12", workspaces: 0, websites: 0, creditBlocks: 0 };
    expect(chosenPlanSearch(chosen as ChosenPlan)).toEqual({ plan: "starter", period: "month_12" });
    const full = { plan: "starter", period: "month_1", workspaces: 1, websites: 3, blocks: 2 } as const;
    expect(chosenPlanSearch(readChosenPlan(full))).toEqual(full);
    expect(chosenPlanSearch(undefined)).toEqual({});
  });
});
