import { publishRefusal, type StoreFacts, storeState, type WebsiteFacts } from "./store-state-rules";

const draft: StoreFacts = { setUp: true, published: false, suspended: false, policiesWritten: true };
const published: StoreFacts = { ...draft, published: true };
const paid: WebsiteFacts = { source: "subscription", locked: false, has: true };

describe("a store's state", () => {
  it("draft: created or unpublished, whatever the plan", () => {
    expect(storeState(draft, paid, true)).toBe("draft");
    expect(storeState({ ...draft, setUp: false }, { source: "none", locked: false, has: false }, true)).toBe("draft");
    expect(storeState(draft, { source: "trial", locked: false, has: false }, true)).toBe("draft");
  });

  it("published: published, in an active workspace that has its website", () => {
    expect(storeState(published, paid, true)).toBe("published");
  });

  it("unavailable: the workspace lost its website or is locked; having both again publishes at once", () => {
    expect(storeState(published, { ...paid, has: false }, true)).toBe("unavailable");
    expect(storeState(published, { ...paid, locked: true }, true)).toBe("unavailable");
    expect(storeState(published, { source: "none", locked: false, has: false }, true)).toBe("unavailable");
    expect(storeState(published, paid, true)).toBe("published");
  });

  it("unavailable: staff switched every store off, whatever the plan; a draft stays a draft", () => {
    expect(storeState(published, paid, false)).toBe("unavailable");
    expect(storeState(draft, paid, false)).toBe("draft");
  });

  it("suspended: staff's word, over everything else", () => {
    expect(storeState({ ...published, suspended: true }, paid, true)).toBe("suspended");
    expect(storeState({ ...draft, suspended: true }, paid, true)).toBe("suspended");
    expect(storeState({ ...published, suspended: true }, { ...paid, has: false }, true)).toBe("suspended");
  });
});

describe("whether a store may be published", () => {
  it("may, in an active workspace on a paying plan that has its website", () => {
    expect(publishRefusal(draft, paid, true)).toBeNull();
  });

  it("says the first thing in the way", () => {
    expect(publishRefusal({ ...draft, suspended: true }, paid, true)).toBe("store_suspended");
    expect(publishRefusal({ ...draft, setUp: false }, paid, true)).toBe("store_not_set_up");
    expect(publishRefusal(draft, { ...paid, locked: true }, true)).toBe("workspace_locked");
    expect(publishRefusal(draft, { source: "trial", locked: false, has: false }, true)).toBe("publish_needs_plan");
    expect(publishRefusal(draft, { source: "none", locked: false, has: false }, true)).toBe("plan_required");
    expect(publishRefusal(draft, { ...paid, has: false }, true)).toBe("website_not_paid");
  });

  it("is closed while staff keep publishing closed, before anything about the plan", () => {
    expect(publishRefusal(draft, paid, false)).toBe("publishing_closed");
    expect(publishRefusal(draft, { source: "none", locked: false, has: false }, false)).toBe("publishing_closed");
    expect(publishRefusal({ ...draft, setUp: false }, paid, false)).toBe("store_not_set_up");
  });

  it("asks for the policies last: only when nothing else is in the way", () => {
    const unwritten = { ...draft, policiesWritten: false };
    expect(publishRefusal(unwritten, paid, true)).toBe("policies_missing");
    expect(publishRefusal(unwritten, { source: "trial", locked: false, has: false }, true)).toBe("publish_needs_plan");
    expect(publishRefusal(unwritten, { ...paid, has: false }, true)).toBe("website_not_paid");
    expect(publishRefusal(unwritten, paid, false)).toBe("publishing_closed");
    // A store that is public stays so whatever its policies say now: the state never reads them.
    expect(storeState({ ...unwritten, published: true }, paid, true)).toBe("published");
  });

  it("a trial cannot publish even with a website staff gave", () => {
    expect(publishRefusal(draft, { source: "trial", locked: false, has: true }, true)).toBe("publish_needs_plan");
  });
});
