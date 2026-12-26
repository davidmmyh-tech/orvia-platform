import { allows, BYTES_PER_MB, parseLimits, planSource, storageAllows, storageLimitBytes, usedMb, withAddOns, withExtraCredits, withOverrides, withoutPlan } from "./limit-rules";

describe("limit rules", () => {
  describe("planSource", () => {
    it("a paying subscription is the plan", () => {
      expect(planSource("active")).toBe("subscription");
      expect(planSource("past_due")).toBe("subscription");
    });

    it("anything else is the free account", () => {
      expect(planSource("pending_payment")).toBe("none");
      expect(planSource("canceled")).toBe("none");
      expect(planSource(null)).toBe("none");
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
      storageMb: { unlimited: false, max: 0 },
    });
  });

  it("an override replaces one feature only", () => {
    const base = parseLimits({ users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: true } });
    expect(withOverrides(base, { workspaces: { unlimited: true } })).toEqual({ ...base, workspaces: { unlimited: true } });
  });

  it("add-ons add to a limited feature and leave unlimited ones as they are", () => {
    const base = parseLimits({ users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 } });
    expect(withAddOns(base, { users: 2, workspaces: 4 })).toEqual({ users: { unlimited: false, max: 5 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 0 } });
  });

  it("extra monthly credits join the allowance, and add nothing to an unlimited one", () => {
    const base = parseLimits({ aiCredits: { unlimited: false, max: 500 } });
    expect(withExtraCredits(base, 1_000).aiCredits).toEqual({ unlimited: false, max: 1_500 });
    expect(withExtraCredits(base, 0)).toBe(base);
    expect(withExtraCredits({ ...base, aiCredits: { unlimited: true } }, 1_000).aiCredits).toEqual({ unlimited: true });
  });

  it("gifts of storage add to a limited storage, and leave unlimited storage as it is", () => {
    const base = parseLimits({ users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } });
    expect(withAddOns(base, { users: 1, storageMb: 500 })).toMatchObject({ users: { unlimited: false, max: 4 }, workspaces: { unlimited: false, max: 1 }, storageMb: { unlimited: false, max: 1524 }, aiCredits: { unlimited: false, max: 500 } });
    expect(withAddOns({ ...base, storageMb: { unlimited: true } }, { storageMb: 500 }).storageMb).toEqual({ unlimited: true });
  });

  it("with no plan people stay as the last paid period stated and one workspace stays; credits and storage go, even unlimited ones", () => {
    const stated = parseLimits({ users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: true }, storageMb: { unlimited: false, max: 1024 } });
    expect(withoutPlan(stated)).toEqual({ users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 0 }, storageMb: { unlimited: false, max: 0 } });
    // Never paid: the owner alone and one workspace (decided 2026-12-21).
    expect(withoutPlan(null)).toEqual({ users: { unlimited: false, max: 1 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 0 }, storageMb: { unlimited: false, max: 0 } });
  });

  describe("storage", () => {
    const oneGb = { unlimited: false as const, max: 1024 };

    it("allows up to the limit to the byte, and refuses one byte more", () => {
      const limit = 1024 * BYTES_PER_MB;
      expect(storageLimitBytes(oneGb)).toBe(limit);
      expect(storageAllows(oneGb, limit - 10, 10)).toBe(true);
      expect(storageAllows(oneGb, limit - 10, 11)).toBe(false);
      expect(storageAllows(oneGb, limit, 1)).toBe(false);
    });

    it("a limit of 0 refuses every file, and unlimited refuses none", () => {
      expect(storageAllows({ unlimited: false, max: 0 }, 0, 1)).toBe(false);
      expect(storageAllows({ unlimited: true }, 10 ** 12, 10 ** 9)).toBe(true);
      expect(storageLimitBytes({ unlimited: true })).toBeNull();
    });

    it("shows whole MB in use, rounded up", () => {
      expect(usedMb(0)).toBe(0);
      expect(usedMb(1)).toBe(1);
      expect(usedMb(BYTES_PER_MB)).toBe(1);
      expect(usedMb(BYTES_PER_MB + 1)).toBe(2);
    });
  });
});
