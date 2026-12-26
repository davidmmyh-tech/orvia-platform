import { campaignStateOf } from "./campaign-rules";

describe("campaignStateOf", () => {
  it("is a draft until its plan is approved, being prepared while tasks are open, created once all that were not cancelled are approved", () => {
    expect(campaignStateOf(false, [])).toBe("draft");
    expect(campaignStateOf(true, ["queued", "waiting"])).toBe("preparing");
    expect(campaignStateOf(true, ["approved", "in_review"])).toBe("preparing");
    expect(campaignStateOf(true, ["approved", "cancelled"])).toBe("created");
    expect(campaignStateOf(true, ["cancelled"])).toBe("preparing");
    expect(campaignStateOf(true, [])).toBe("preparing");
  });
});
