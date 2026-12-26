import { betterDeal, type DealContents, DEAL_FEATURES, type DealFeature, withExtras } from "./better-deal-rules";

const max = (value: number) => ({ unlimited: false as const, max: value });
const unlimited = { unlimited: true as const };

const small: DealContents = { includesMarketing: true, includesOwnDomain: false, websites: 0, customDesigns: 0, users: max(2), workspaces: max(1), aiCredits: max(500), storageMb: max(1024), rollover: { enabled: false, cap: null } };
/** At least the small package with two workspaces and 500 credits added. */
const big: DealContents = { ...small, users: max(5), workspaces: max(3), aiCredits: max(1000), storageMb: max(5120) };
const extras = { workspaces: 2, websites: 0, credits: 500 };
const chosen = { packageId: "small", contents: withExtras(small, extras), total: 90_000 };
const offer = (contents: DealContents, amount = 80_000, packageId = "big") => ({ packageId, contents, amount });

describe("betterDeal", () => {
  it("offers a package that gives at least the same for less, with what is more and how much less", () => {
    const deal = betterDeal(chosen, [offer(big)]);
    expect(deal).toMatchObject({ offer: { packageId: "big" }, saving: 10_000 });
    // Workspaces and credits are the same, so they are not said to be more.
    expect(deal!.more).toEqual([
      { feature: "users", has: 2, gives: 5 },
      { feature: "storageMb", has: 1024, gives: 5120 },
    ]);
  });

  it("is quiet for the same price, or a higher one", () => {
    expect(betterDeal(chosen, [offer(big, 90_000)])).toBeNull();
    expect(betterDeal(chosen, [offer(big, 90_001)])).toBeNull();
    expect(betterDeal(chosen, [offer(big, 89_999)])).toMatchObject({ saving: 1 });
  });

  it("is quiet when the chosen package is the only one, or offers nothing better than itself", () => {
    expect(betterDeal(chosen, [])).toBeNull();
    expect(betterDeal(chosen, [offer(big, 10_000, "small")])).toBeNull();
  });

  /** Everything at once, so each thing can be one less than it. */
  const full: DealContents = { includesMarketing: true, includesOwnDomain: true, websites: 2, customDesigns: 1, users: max(5), workspaces: max(3), aiCredits: max(1000), storageMb: max(5120), rollover: { enabled: true, cap: 200 } };
  const less: Record<DealFeature, Partial<DealContents>> = {
    marketing: { includesMarketing: false },
    websites: { websites: 1 },
    ownDomain: { includesOwnDomain: false },
    customDesigns: { customDesigns: 0 },
    users: { users: max(4) },
    workspaces: { workspaces: max(2) },
    aiCredits: { aiCredits: max(999) },
    rollover: { rollover: { enabled: true, cap: 199 } },
    storageMb: { storageMb: max(5119) },
  };

  it.each(DEAL_FEATURES)("is quiet when only %s is one less", (feature) => {
    const near = { packageId: "full", contents: full, total: 90_000 };
    expect(betterDeal(near, [offer(full)])).toMatchObject({ saving: 10_000, more: [] });
    expect(betterDeal(near, [offer({ ...full, ...less[feature], ...(feature === "users" ? {} : { users: max(500) }) })])).toBeNull();
  });

  it("reads unlimited as above every number, never as a number", () => {
    const deal = betterDeal(chosen, [offer({ ...big, workspaces: unlimited, aiCredits: unlimited })]);
    expect(deal!.more).toContainEqual({ feature: "workspaces", has: 3, gives: null });
    // Nothing is carried over when nothing runs out: rollover is not said to be more.
    expect(deal!.more.map((gain) => gain.feature)).not.toContain("rollover");
    expect(betterDeal({ ...chosen, contents: { ...chosen.contents, users: unlimited } }, [offer({ ...big, users: max(1_000_000) })])).toBeNull();
    // Unlimited credits cover a rollover the chosen package has.
    expect(betterDeal({ ...chosen, contents: { ...chosen.contents, rollover: { enabled: true, cap: 100 } } }, [offer({ ...big, aiCredits: unlimited })])).not.toBeNull();
  });

  it("takes the cheapest of several, and the first of two at one price", () => {
    expect(betterDeal(chosen, [offer(big, 80_000, "a"), offer(big, 70_000, "b"), offer(big, 70_000, "c")])).toMatchObject({ offer: { packageId: "b" }, saving: 20_000 });
  });
});

describe("withExtras", () => {
  it("counts what was added, and leaves unlimited unlimited", () => {
    expect(withExtras(small, { workspaces: 1, websites: 2, credits: 500 })).toMatchObject({ workspaces: max(2), websites: 2, aiCredits: max(1000), users: max(2) });
    expect(withExtras({ ...small, workspaces: unlimited, aiCredits: unlimited }, extras)).toMatchObject({ workspaces: unlimited, aiCredits: unlimited });
  });
});
