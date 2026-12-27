import { describe, expect, it } from "vitest";
import { choiceOf, chosenOf, extrasOf } from "./purchase.rules";

const NONE = { workspaces: 0, websites: 0, aiCredits: 0 };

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
});
