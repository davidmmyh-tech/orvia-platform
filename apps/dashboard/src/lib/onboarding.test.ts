import { describe, expect, it } from "vitest";
import { onboardingHold } from "./onboarding";

const onboarding = { workspaceId: "w1", steps: [{ key: "team" as const, done: false }], next: "team" as const };
const me = (held: boolean) => ({
  accounts: [
    { id: "a1", onboarding: held ? onboarding : null },
    { id: "a2", onboarding: null },
  ],
  workspaces: [
    { id: "w1", accountId: "a1" },
    { id: "w2", accountId: "a1" },
    { id: "w3", accountId: "a2" },
  ],
}) as never;

describe("onboardingHold", () => {
  it("leads every page of the onboarding account's workspaces to its onboarding page", () => {
    expect(onboardingHold(me(true), "/w/w1")).toBe("w1");
    expect(onboardingHold(me(true), "/w/w1/dashboard")).toBe("w1");
    expect(onboardingHold(me(true), "/w/w1/website/editor")).toBe("w1");
    expect(onboardingHold(me(true), "/w/w2/brief")).toBe("w1");
  });

  it("leaves the onboarding page itself, other accounts' workspaces and account pages free", () => {
    expect(onboardingHold(me(true), "/w/w1/onboarding")).toBeNull();
    expect(onboardingHold(me(true), "/w/w3")).toBeNull();
    expect(onboardingHold(me(true), "/accounts/a1/billing")).toBeNull();
    expect(onboardingHold(me(true), "/settings/profile")).toBeNull();
  });

  it("holds nothing once the account is set up", () => {
    expect(onboardingHold(me(false), "/w/w1")).toBeNull();
  });
});
