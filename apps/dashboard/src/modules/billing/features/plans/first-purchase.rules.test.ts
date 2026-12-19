import { describe, expect, it } from "vitest";
import type { SubscriptionQuote } from "../../shared/billing.service";
import { choiceOf, keepAfter, NO_EXTRAS, slotCount } from "./first-purchase.rules";

const quote = {
  workspaces: [
    { id: "w1", name: "Test Business 1", stays: true },
    { id: "w2", name: "Second shop", stays: false },
  ],
} as SubscriptionQuote;

describe("first purchase rules", () => {
  it("sends the plan alone when nothing extra was chosen", () => {
    expect(choiceOf("p1", "month_1", NO_EXTRAS)).toEqual({ packageId: "p1", period: "month_1" });
  });

  it("sends the slots and the workspaces to keep when chosen", () => {
    expect(choiceOf("p1", "month_1", { workspaces: 1, websites: 0, keep: ["w2"] })).toEqual({
      packageId: "p1",
      period: "month_1",
      lines: { workspaces: 1, websites: 0 },
      keepWorkspaceIds: ["w2"],
    });
  });

  it("keeps a typed number of slots inside what a purchase takes", () => {
    expect(slotCount(3)).toBe(3);
    expect(slotCount(-2)).toBe(0);
    expect(slotCount(99)).toBe(50);
    expect(slotCount(Number.NaN)).toBe(0);
    expect(slotCount(2.7)).toBe(2);
  });

  it("builds the keep list from who stays, with the ticked one added or taken out", () => {
    expect(keepAfter(quote, "w2", true)).toEqual(["w1", "w2"]);
    expect(keepAfter(quote, "w1", false)).toEqual([]);
  });
});
