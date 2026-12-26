import { describe, expect, it } from "vitest";
import type { SubscriptionQuote } from "../../shared/billing.service";
import { amountOf, choiceOf, chosenOf, extrasOf, keepAfter } from "./purchase.rules";

const NONE = { workspaces: 0, websites: 0, aiCredits: 0 };
const quote = {
  workspaces: [
    { id: "w1", name: "Test Business 1", stays: true },
    { id: "w2", name: "Second shop", stays: false },
  ],
} as SubscriptionQuote;

describe("purchase rules", () => {
  it("sends the plan alone when nothing extra was chosen, and the extras and who stays when chosen", () => {
    expect(choiceOf("p1", "month_1", NONE, null)).toEqual({ packageId: "p1", period: "month_1" });
    expect(choiceOf("p1", "month_1", { ...NONE, workspaces: 1, aiCredits: 2 }, ["w2"])).toEqual({
      packageId: "p1",
      period: "month_1",
      lines: { workspaces: 1, websites: 0, aiCredits: 2 },
      keepWorkspaceIds: ["w2"],
    });
  });

  it("starts with the choice that came along, only as far as the package offers it", () => {
    const chosen = { packageKey: "starter", period: "month_1", workspaces: 2, websites: 9, creditBlocks: 3 } as const;
    const place = { monthlyPrice: 9_900, max: 5 };
    expect(extrasOf({ workspaces: null, websites: place, aiCredits: { ...place, credits: 500 } }, chosen)).toEqual({ workspaces: 0, websites: 5, aiCredits: 3 });
    expect(extrasOf({ workspaces: null, websites: null, aiCredits: null }, chosen)).toEqual(NONE);
    expect(extrasOf({ workspaces: place, websites: place, aiCredits: null }, { packageKey: "starter", period: "month_1" })).toEqual(NONE);
    expect(chosenOf("starter", "month_1", { workspaces: 2, websites: 1, aiCredits: 3 })).toEqual({ ...chosen, websites: 1 });
  });

  it("adds up a quote's lines of one kind", () => {
    const line = (feature: "workspaces" | "aiCredits", amount: number) => ({ feature, amount, monthlyPrice: amount, credits: null, days: null, workspaceName: null });
    expect(amountOf([line("aiCredits", 100), line("workspaces", 7), line("aiCredits", 100)], "aiCredits")).toBe(200);
    expect(amountOf([], "workspaces")).toBe(0);
  });

  it("builds the keep list from who stays, with the ticked one added or taken out", () => {
    expect(keepAfter(quote, "w2", true)).toEqual(["w1", "w2"]);
    expect(keepAfter(quote, "w1", false)).toEqual([]);
  });
});
