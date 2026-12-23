import { describe, expect, it } from "vitest";
import { readStep, stepAfter, stepBefore, stepToShow } from "./onboarding.schema";

const onboarding = (done: boolean[]) => ({
  workspaceId: "w1",
  steps: (["team", "brief", "brand", "store"] as const).map((key, i) => ({ key, done: done[i]! })),
  next: null,
});

describe("onboarding steps", () => {
  it("opens the first step not done, or one already done, never one further on", () => {
    const o = onboarding([true, true, false, false]);
    expect(stepToShow(o, undefined)).toBe("brand");
    expect(stepToShow(o, "team")).toBe("team");
    expect(stepToShow(o, "brand")).toBe("brand");
    expect(stepToShow(o, "store")).toBe("brand");
  });

  it("shows the end once every step is done, and any step asked for", () => {
    const o = onboarding([true, true, true, true]);
    expect(stepToShow(o, undefined)).toBe("done");
    expect(stepToShow(o, "store")).toBe("store");
  });

  it("goes forward and back through the steps there are", () => {
    const o = { ...onboarding([true, false, false, false]), steps: onboarding([true, false, false, false]).steps.filter((s) => s.key !== "store") };
    expect(stepAfter(o, "brief")).toBe("brand");
    expect(stepAfter(o, "brand")).toBe("done");
    expect(stepBefore(o, "done")).toBe("brand");
    expect(stepBefore(o, "team")).toBeNull();
  });

  it("reads only a known step from the address", () => {
    expect(readStep("brand")).toBe("brand");
    expect(readStep("billing")).toBeUndefined();
    expect(readStep(3)).toBeUndefined();
  });
});
