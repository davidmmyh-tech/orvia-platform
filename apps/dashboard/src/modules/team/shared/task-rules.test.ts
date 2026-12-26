import { describe, expect, it } from "vitest";
import { isDirect, namedByMake } from "./task-rules";

/** docs/features/videos.md, In a campaign's plan */
describe("what kind of work a task is", () => {
  it("is asked for directly when it has no campaign and says what it makes", () => {
    expect(isDirect({ campaignId: null, make: "model3d" })).toBe(true);
    expect(isDirect({ campaignId: null, make: "video" })).toBe(true);
    // A plan gives the Videographer a task with `make` too.
    expect(isDirect({ campaignId: "c1", make: "video" })).toBe(false);
    expect(isDirect({ campaignId: "c1", make: null })).toBe(false);
    expect(isDirect({ campaignId: null, make: null })).toBe(false);
  });

  it("is called by what it makes when asked for directly, and by what the plan asked for otherwise", () => {
    expect(namedByMake({ campaignId: null, make: "video", what: "Slow and calm" })).toBe(true);
    expect(namedByMake({ campaignId: "c1", make: "video", what: "A short video of the gift sets" })).toBe(false);
    expect(namedByMake({ campaignId: "c1", make: "video", what: "" })).toBe(true);
    expect(namedByMake({ campaignId: "c1", make: null, what: "Three posts" })).toBe(false);
  });
});
