import { describe, expect, it } from "vitest";
import { MAX_GOAL_LENGTH, startCampaignSchema } from "./start-campaign.schema";

describe("startCampaignSchema", () => {
  it("takes a goal, trimmed", () => {
    expect(startCampaignSchema.parse({ goal: "  Winter launch  " })).toEqual({
      goal: "Winter launch",
    });
  });

  it("refuses an empty goal and one over the cap", () => {
    expect(startCampaignSchema.safeParse({ goal: "   " }).success).toBe(false);
    expect(startCampaignSchema.safeParse({ goal: "a".repeat(MAX_GOAL_LENGTH) }).success).toBe(true);
    expect(startCampaignSchema.safeParse({ goal: "a".repeat(MAX_GOAL_LENGTH + 1) }).success).toBe(
      false,
    );
  });
});
