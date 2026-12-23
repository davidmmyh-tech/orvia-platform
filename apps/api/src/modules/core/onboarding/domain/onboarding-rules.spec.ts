import { nextStep, onboards } from "./onboarding-rules";

describe("onboarding rules", () => {
  const day = new Date("2026-12-23T10:00:00Z");

  it("holds only an account opened with onboarding, unfinished, with its workspace, while the flag is on", () => {
    const opened = { onboardingFrom: day, onboardedAt: null, onboardingWorkspaceId: "w" };
    expect(onboards(opened, true)).toBe(true);
    expect(onboards(opened, false)).toBe(false);
    expect(onboards({ ...opened, onboardingFrom: null }, true)).toBe(false);
    expect(onboards({ ...opened, onboardedAt: day }, true)).toBe(false);
    expect(onboards({ ...opened, onboardingWorkspaceId: null }, true)).toBe(false);
  });

  it("takes the steps in order, and none once all are done", () => {
    expect(nextStep({ team: false, brief: true, brand: true, store: true })).toBe("team");
    expect(nextStep({ team: true, brief: false, brand: false, store: true })).toBe("brief");
    expect(nextStep({ team: true, brief: true, brand: true, store: false })).toBe("store");
    expect(nextStep({ team: true, brief: true, brand: true, store: true })).toBeNull();
  });
});
