import { describe, expect, it } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { addBlockedBy, creditsLeft } from "./limits";

const usage = (users: { max: number | null; used: number }) =>
  meUsage({
    features: [
      {
        feature: "users",
        limit:
          users.max === null
            ? { unlimited: true, max: null }
            : { unlimited: false, max: users.max },
        used: users.used,
        overridden: false,
        addOns: 0,
        gifts: 0,
      },
    ],
  });

describe("addBlockedBy", () => {
  it("lets one more in below the limit, and with no limit", () => {
    expect(addBlockedBy(meAccount({ usage: usage({ max: 3, used: 2 }) }), "users")).toBeNull();
    expect(addBlockedBy(meAccount({ usage: usage({ max: null, used: 40 }) }), "users")).toBeNull();
  });

  it("refuses at the limit, add-ons already counted in it; with no plan the last plan's limit still counts", () => {
    expect(addBlockedBy(meAccount({ usage: usage({ max: 3, used: 3 }) }), "users")).toBe("limit");
    expect(addBlockedBy(meAccount({ usage: usage({ max: 3, used: 5 }) }), "users")).toBe("limit");
    const ended = (used: number) =>
      meAccount({ plan: "none", usage: { ...usage({ max: 3, used }), plan: "none" } });
    expect(addBlockedBy(ended(2), "users")).toBeNull();
    expect(addBlockedBy(ended(3), "users")).toBe("no_plan");
  });
});

describe("creditsLeft", () => {
  it("adds this month's and packs; null when unlimited", () => {
    expect(creditsLeft(meAccount())).toBe(820);
    expect(
      creditsLeft(
        meAccount({
          usage: meUsage({
            credits: {
              unlimited: true,
              allowance: null,
              monthly: 0,
              packs: 0,
              low: false,
              nextResetAt: null,
            },
          }),
        }),
      ),
    ).toBeNull();
  });
});
