import { describe, expect, it } from "vitest";
import { activeSubscription, lines, packages, slot } from "../../shared/billing.fixtures";
import type { Lines, PublicPackages, Subscription } from "../../shared/billing.service";
import { changesOf, pickFrom, pickOver, type PlanPick, quoteBody, savedPick } from "./change.rules";

const subscription = activeSubscription as unknown as Subscription;
const saved: PlanPick = { packageId: subscription.package.id, period: "month_1", workspaces: 1, websites: 0, aiCredits: 2 };
const onSale = packages.packages as unknown as PublicPackages["packages"];
const team = onSale[1]!;

describe("change rules", () => {
  it("reads the plan as it renews: the scheduled package, the places held and the next period's credits", () => {
    const data = lines(true, { slots: [slot()], credits: { now: { blocks: 1, credits: 500 }, next: 2, offer: null, max: 50, unavailable: null } }) as Lines;
    expect(savedPick(subscription, data)).toEqual(saved);
    const scheduled = { ...subscription, scheduledChange: { package: { id: "p2", key: "team" }, period: "month_12" } } as Subscription;
    expect(savedPick(scheduled, data)).toMatchObject({ packageId: "p2", period: "month_12" });
  });

  it("never goes below the places already paid for", () => {
    expect(pickOver(saved, { workspaces: 0 }).workspaces).toBe(1);
    expect(pickOver(saved, { workspaces: 3 }).workspaces).toBe(3);
    expect(pickOver(saved, { aiCredits: 0 }).aiCredits).toBe(0);
  });

  it("asks only for what differs, and is done when nothing does", () => {
    expect(changesOf(saved, saved)).toMatchObject({ any: false, buying: false });
    expect(quoteBody(saved, saved)).toEqual({});
    const pick = { ...saved, packageId: "p2", workspaces: 3, aiCredits: 0 };
    expect(changesOf(saved, pick)).toEqual({ terms: true, credits: true, buys: { workspaces: 2, websites: 0 }, buying: true, any: true });
    expect(quoteBody(saved, pick)).toEqual({ packageId: "p2", period: "month_1", workspaces: 2, aiCredits: 0 });
  });

  it("takes a choice from the landing as a change, and nothing of one that is not on sale", () => {
    expect(pickFrom({ packageKey: team.key, period: "month_12", workspaces: 2, websites: 0, creditBlocks: 0 }, onSale)).toEqual({ packageId: team.id, period: "month_12", workspaces: 2 });
    expect(pickFrom({ packageKey: team.key, period: "month_3" }, onSale)).toEqual({});
    expect(pickFrom({ packageKey: "nothing", period: "month_1" }, onSale)).toEqual({});
    expect(pickFrom(undefined, onSale)).toEqual({});
  });
});
