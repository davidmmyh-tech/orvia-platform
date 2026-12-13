import { allows, parseLimits, planSource, trialRunning, withAddOns, withOverrides } from "./limit-rules";

const now = new Date("2026-06-10T12:00:00Z");
const later = new Date("2026-06-11T12:00:00Z");
const earlier = new Date("2026-06-09T12:00:00Z");

describe("limit rules", () => {
  describe("planSource", () => {
    it("a paying subscription wins over a running trial", () => {
      expect(planSource("active", { endsAt: later, replacedAt: null }, now)).toBe("subscription");
      expect(planSource("past_due", null, now)).toBe("subscription");
    });

    it("a first payment in progress leaves the trial in charge", () => {
      expect(planSource("pending_payment", { endsAt: later, replacedAt: null }, now)).toBe("trial");
      expect(planSource("pending_payment", null, now)).toBe("none");
    });

    it("an ended, replaced or missing trial gives nothing", () => {
      expect(planSource(null, { endsAt: earlier, replacedAt: null }, now)).toBe("none");
      expect(planSource("canceled", { endsAt: later, replacedAt: earlier }, now)).toBe("none");
      expect(planSource(null, null, now)).toBe("none");
    });

    it("a trial ends exactly at its end", () => {
      expect(trialRunning({ endsAt: now, replacedAt: null }, now)).toBe(false);
    });
  });

  describe("allows", () => {
    it("refuses at the boundary and allows below it", () => {
      expect(allows({ unlimited: false, max: 3 }, 2)).toBe(true);
      expect(allows({ unlimited: false, max: 3 }, 3)).toBe(false);
      expect(allows({ unlimited: false, max: 0 }, 0)).toBe(false);
    });

    it("unlimited never refuses", () => {
      expect(allows({ unlimited: true }, 1_000_000)).toBe(true);
    });
  });

  it("reads a malformed limit as 0, so it refuses", () => {
    expect(parseLimits({ users: { unlimited: false, max: 2 }, workspaces: "x" })).toEqual({
      users: { unlimited: false, max: 2 },
      workspaces: { unlimited: false, max: 0 },
      aiCredits: { unlimited: false, max: 0 },
    });
  });

  it("an override replaces one feature only", () => {
    const base = parseLimits({ users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: true } });
    expect(withOverrides(base, { workspaces: { unlimited: true } })).toEqual({ ...base, workspaces: { unlimited: true } });
  });

  it("add-ons add to a limited feature and leave unlimited ones as they are", () => {
    const base = parseLimits({ users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 } });
    expect(withAddOns(base, { users: 2, workspaces: 4 })).toEqual({ users: { unlimited: false, max: 5 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 } });
  });
});
