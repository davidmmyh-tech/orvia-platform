import { Injectable } from "@nestjs/common";
import type { BillingPeriod, Currency, LineFeature, PriceRegion } from "@/generated/prisma/enums";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { ADD_ON_SETTING_ID } from "../add-ons/add-on-rules";
import type { ChargedLine } from "../payments/payments";
import { firstLineRefusal, freeSlots, LINE_FEATURES, lineTotal, parseLinePrices, renewalTotal, slotsToRenew, slotUsers, whoStays } from "./line-rules";

/** What the next period would be bought at (the subscription service's offer). */
export interface RenewalTerms {
  /** The package version's limits, as stored. */
  limits: unknown;
  websitesCovered: number;
  period: BillingPeriod;
  region: PriceRegion;
  amount: number;
  currency: Currency;
}

/** One kind of slot at the next renewal. */
export interface SlotCount {
  /** Slots that count now. */
  now: number;
  /** Of them, nobody uses now. */
  free: number;
  /** Slots the renewal charges. */
  renewing: number;
  /** Of those, slots nobody would use. */
  freeRenewing: number;
}

/** What a first purchase would charge and who would keep their place (renewing-lines.md). */
export interface FirstQuote {
  planAmount: number;
  currency: Currency;
  period: BillingPeriod;
  total: number;
  /** The slots asked for, workspaces first, each with the workspace that would use it. */
  lines: (ChargedLine & { feature: LineFeature })[];
  offers: { feature: LineFeature; monthlyPrice: number | null; amount: number | null; unavailable: "unlimited" | "not_sold" | null }[];
  covered: { workspaces: number | null; websites: number };
  slotsToKeepAll: number;
  /** Workspaces in use, oldest first. */
  workspaces: { id: string; name: string; stays: boolean }[];
  /** A workspace id in `keep` that is not one in use in this account. */
  unknownWorkspace: boolean;
}

/** What a renewal would charge and who would keep their place (renewing-lines.md). */
export interface RenewalQuote {
  planAmount: number;
  currency: Currency;
  period: BillingPeriod;
  /** The plan and every slot that renews. */
  total: number;
  /** The slots charged, workspaces first, each with the workspace that would use it. */
  lines: (ChargedLine & { feature: LineFeature })[];
  slots: Record<LineFeature, SlotCount>;
  /** Workspaces in use now that keep their place, and those the renewal locks. */
  stay: string[];
  leave: string[];
  /** Workspaces whose website is on now and stays on, and those it is switched off for. */
  websitesStay: string[];
  websitesLeave: string[];
}

/**
 * Works out a renewal before it is charged (renewing-lines.md): how many slots it pays for, at
 * the monthly prices in force now, which workspace each is for, and which workspaces and websites
 * are left without a place. The one calculation the renewal job, the 7-day email and the owner's
 * renewal list all read. Reads only; charging and locking are done by their callers.
 */
@Injectable()
export class RenewalQuotes {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
  ) {}

  /**
   * A first purchase: the plan and the slots asked for, each for the whole period at today's
   * monthly price. `keep`: the workspaces to keep first when there is not room for all. Locked
   * workspaces are in the list too: a plan that starts brings back what it has room for.
   * A kind of line that cannot be included is charged nothing and says why in its offer.
   */
  async first(accountId: string, terms: RenewalTerms, ask: { workspaces: number; websites: number }, keep?: readonly string[]): Promise<FirstQuote> {
    const [setting, covered, workspaces] = await Promise.all([
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID }, select: { linePrices: true } }),
      this.entitlements.workspacesUnder(accountId, terms.limits),
      this.prisma.workspace.findMany({ where: { accountId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, createdAt: true } }),
    ]);
    const prices = parseLinePrices(setting?.linePrices);
    const offers = LINE_FEATURES.map((feature) => {
      const monthlyPrice = prices[feature][terms.region];
      const unavailable = firstLineRefusal(monthlyPrice, feature === "workspaces" && covered.unlimited);
      return { feature, monthlyPrice, amount: monthlyPrice === null ? null : lineTotal(monthlyPrice, terms.period), unavailable };
    });
    const count = (feature: LineFeature) => (offers.find((offer) => offer.feature === feature)!.unavailable ? 0 : ask[feature]);
    const kept = keep ? new Set(keep) : null;
    const { stay } = whoStays(
      workspaces.map((w) => ({ id: w.id, since: w.createdAt, keep: kept ? kept.has(w.id) : true })),
      covered.unlimited ? null : covered.max + count("workspaces"),
    );
    const staying = new Set(stay);
    const nameOf = new Map(workspaces.map((w) => [w.id, w.name]));
    // The bill names slots by age: the oldest staying workspaces are the plan's, the next use the slots.
    const users = slotUsers(workspaces.filter((w) => staying.has(w.id)).map((w) => w.id), covered.unlimited ? 0 : covered.max, count("workspaces"));
    const lines = LINE_FEATURES.flatMap((feature) => {
      const offer = offers.find((each) => each.feature === feature)!;
      return Array.from({ length: count(feature) }, (_, i) => {
        const user = feature === "workspaces" ? users[i] : null;
        // No website is on before a first purchase: a website slot starts free.
        return { feature, amount: offer.amount ?? 0, monthlyPrice: offer.monthlyPrice ?? 0, days: null, workspaceName: user ? (nameOf.get(user) ?? null) : null };
      });
    });
    return {
      planAmount: terms.amount,
      currency: terms.currency,
      period: terms.period,
      total: renewalTotal(
        terms.amount,
        lines.map((line) => line.monthlyPrice),
        terms.period,
      ),
      lines,
      offers,
      covered: { workspaces: covered.unlimited ? null : covered.max, websites: terms.websitesCovered },
      slotsToKeepAll: covered.unlimited ? 0 : Math.max(0, workspaces.length - covered.max),
      workspaces: workspaces.map((w) => ({ id: w.id, name: w.name, stays: staying.has(w.id) })),
      unknownWorkspace: kept !== null && [...kept].some((id) => !nameOf.has(id)),
    };
  }

  async quote(sub: { id: string; accountId: string }, terms: RenewalTerms): Promise<RenewalQuote> {
    const [setting, plan, next, workspaces, lines] = await Promise.all([
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID }, select: { linePrices: true } }),
      this.entitlements.plan(sub.accountId),
      this.entitlements.workspacesUnder(sub.accountId, terms.limits),
      this.prisma.workspace.findMany({ where: { accountId: sub.accountId, lockedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, createdAt: true, keepAtRenewal: true, websiteOnAt: true, websiteKeepAtRenewal: true } }),
      this.prisma.subscriptionLine.findMany({ where: { subscriptionId: sub.id, endedAt: null }, select: { feature: true, renews: true } }),
    ]);
    const prices = parseLinePrices(setting?.linePrices);
    const nameOf = new Map(workspaces.map((w) => [w.id, w.name]));
    const have = (feature: LineFeature) => lines.filter((line) => line.feature === feature);
    // A line with no price in the region now cannot be charged, so it does not renew.
    const ticked = (feature: LineFeature) => (prices[feature][terms.region] === null ? 0 : have(feature).filter((line) => line.renews).length);

    // Workspaces: what the next package covers needs no slot.
    const now = plan.limits.workspaces;
    const coveredNow = now.unlimited ? Number.POSITIVE_INFINITY : now.max - plan.slots.workspaces;
    const free = freeSlots(have("workspaces").length, workspaces.length, coveredNow);
    const kept = workspaces.filter((w) => w.keepAtRenewal).length;
    const renewing = next.unlimited ? 0 : slotsToRenew({ ticked: ticked("workspaces"), kept, free, covered: next.max });
    const { stay, leave } = whoStays(
      workspaces.map((w) => ({ id: w.id, since: w.createdAt, keep: w.keepAtRenewal })),
      next.unlimited ? null : next.max + renewing,
    );

    // Websites: of the workspaces that stay. A locked workspace's website is switched off with it.
    const staying = new Set(stay);
    const sites = workspaces.filter((w) => w.websiteOnAt);
    const sitesAfter = sites.filter((w) => staying.has(w.id));
    const sitesFree = freeSlots(have("websites").length, sites.length, plan.websitesCovered);
    const sitesKept = sitesAfter.filter((w) => w.websiteKeepAtRenewal).length;
    const sitesRenewing = slotsToRenew({ ticked: ticked("websites"), kept: sitesKept, free: sitesFree, covered: terms.websitesCovered });
    const websites = whoStays(
      sitesAfter.map((w) => ({ id: w.id, since: w.websiteOnAt!, keep: w.websiteKeepAtRenewal })),
      terms.websitesCovered + sitesRenewing,
    );

    const charged = (feature: LineFeature, count: number, users: (string | null)[]) => {
      const monthlyPrice = prices[feature][terms.region] ?? 0;
      return Array.from({ length: count }, (_, i) => ({ feature, amount: lineTotal(monthlyPrice, terms.period), monthlyPrice, days: null, workspaceName: users[i] ? (nameOf.get(users[i]) ?? null) : null }));
    };
    const quoted = [
      // The bill names slots by age: the oldest staying are the plan's, the next use the slots.
      ...charged("workspaces", renewing, slotUsers(workspaces.filter((w) => staying.has(w.id)).map((w) => w.id), next.unlimited ? 0 : next.max, renewing)),
      ...charged("websites", sitesRenewing, slotUsers(sitesAfter.filter((w) => websites.stay.includes(w.id)).sort((a, b) => a.websiteOnAt!.getTime() - b.websiteOnAt!.getTime()).map((w) => w.id), terms.websitesCovered, sitesRenewing)),
    ];
    const usedBy = (feature: LineFeature) => quoted.filter((line) => line.feature === feature && line.workspaceName !== null).length;
    return {
      planAmount: terms.amount,
      currency: terms.currency,
      period: terms.period,
      total: renewalTotal(
        terms.amount,
        quoted.map((line) => line.monthlyPrice),
        terms.period,
      ),
      lines: quoted,
      slots: {
        workspaces: { now: have("workspaces").length, free, renewing, freeRenewing: renewing - usedBy("workspaces") },
        websites: { now: have("websites").length, free: sitesFree, renewing: sitesRenewing, freeRenewing: sitesRenewing - usedBy("websites") },
      },
      stay,
      leave,
      websitesStay: websites.stay,
      websitesLeave: [...websites.leave, ...sites.filter((w) => !staying.has(w.id)).map((w) => w.id)],
    };
  }
}
