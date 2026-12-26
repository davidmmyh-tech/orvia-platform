import { effectOf } from "./task-approval-rules";
import { mayApprove } from "./task-rules";

/** docs/features/plan-and-tasks.md, What approving does */
describe("approving a draft", () => {
  it("of work asked for directly makes the full model from a preview, and keeps anything else", () => {
    expect(effectOf({ campaignId: null, preview: true, remaining: 0, created: false })).toBe("full_model");
    expect(effectOf({ campaignId: null, preview: false, remaining: 0, created: false })).toBe("kept");
  });

  it("of a campaign's work goes on, creates the campaign with the last one, or adds to one created already", () => {
    expect(effectOf({ campaignId: "c", preview: false, remaining: 2, created: false })).toBe("campaign_continues");
    expect(effectOf({ campaignId: "c", preview: false, remaining: 0, created: false })).toBe("campaign_created");
    expect(effectOf({ campaignId: "c", preview: false, remaining: 0, created: true })).toBe("campaign_done");
  });

  it("is anyone's in a campaign and for a preview; keeping direct work is for those who manage the files", () => {
    expect(mayApprove({ campaignId: "c", preview: false }, false)).toBe(true);
    expect(mayApprove({ campaignId: null, preview: true }, false)).toBe(true);
    expect(mayApprove({ campaignId: null, preview: false }, false)).toBe(false);
    expect(mayApprove({ campaignId: null, preview: false }, true)).toBe(true);
  });
});
