import { afterEach, describe, expect, it, vi } from "vitest";
import { askKey, forgetAsks, isOver, onAsksChange, pendingOf, readAsk, writeAsk } from "./video-place-rules";

/** docs/features/videos.md, "On the store": a video asked from the place it is for. */
describe("a place's ask for a video", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetAsks();
  });

  it("says what the place shows for each state of the task, and nothing once it is over", () => {
    expect((["queued", "waiting", "working", "changes_requested"] as const).map(pendingOf)).toEqual(["making", "making", "making", "making"]);
    expect(pendingOf("in_review")).toBe("review");
    expect(pendingOf("failed")).toBe("failed");
    // Asked and not read yet: it is being made, as far as the place knows.
    expect(pendingOf(undefined)).toBe("making");
    expect([pendingOf("approved"), pendingOf("cancelled")]).toEqual([null, null]);
    expect([isOver("approved"), isOver("cancelled"), isOver("in_review"), isOver("failed")]).toEqual([true, true, false, false]);
  });

  it("remembers per workspace and place, in the tab, and tells who listens", () => {
    const told = vi.fn();
    const stop = onAsksChange(told);
    const key = askKey("w1", "site:essential:home.hero.video");
    expect(key).not.toBe(askKey("w2", "site:essential:home.hero.video"));
    expect(key).not.toBe(askKey("w1", "site:showcase:home.hero.video"));
    expect(readAsk(key)).toBeNull();
    writeAsk(key, "t1");
    expect(readAsk(key)).toBe("t1");
    expect(window.sessionStorage.getItem(key)).toBe("t1");
    writeAsk(key, null);
    expect(readAsk(key)).toBeNull();
    expect(window.sessionStorage.getItem(key)).toBeNull();
    expect(told).toHaveBeenCalledTimes(2);
    stop();
    writeAsk(key, "t2");
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("a place named only for this page stays out of the tab's storage", () => {
    const key = askKey("w1", "page:c12");
    writeAsk(key, "t1", false);
    expect(readAsk(key, false)).toBe("t1");
    expect(window.sessionStorage.getItem(key)).toBeNull();
    writeAsk(key, null, false);
    expect(readAsk(key, false)).toBeNull();
  });

  it("still remembers for this page when the tab's storage refuses", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("refused");
    });
    const key = askKey("w1", "hero");
    expect(readAsk(key)).toBeNull();
    writeAsk(key, "t1");
    expect(readAsk(key)).toBe("t1");
  });
});
