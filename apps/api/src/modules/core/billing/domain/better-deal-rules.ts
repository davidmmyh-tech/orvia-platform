/**
 * The better-deal hint (docs/features/billing/customize-a-plan.md): whether another package on
 * sale gives at least everything the owner chose, for less in the same period. Pure: no database.
 */
import type { Limit } from "@orvistra/content";

/** Everything two packages are compared on, in the order the hint lists what is more. */
export const DEAL_FEATURES = ["marketing", "websites", "ownDomain", "customDesigns", "users", "workspaces", "aiCredits", "rollover", "storageMb"] as const;
export type DealFeature = (typeof DEAL_FEATURES)[number];

/** What a package gives, with anything added to it. */
export interface DealContents {
  includesMarketing: boolean;
  includesOwnDomain: boolean;
  websites: number;
  customDesigns: number;
  users: Limit;
  workspaces: Limit;
  aiCredits: Limit;
  storageMb: Limit;
  rollover: { enabled: boolean; cap: number | null };
}

/** What is chosen now: its package with the extras counted in, and what all of it costs. */
export interface ChosenDeal {
  packageId: string;
  contents: DealContents;
  total: number;
}

/** Another package, as it is sold for the same period with nothing added. */
export interface OfferedDeal {
  packageId: string;
  contents: DealContents;
  amount: number;
}

/** One thing the other package has more of. Null: unlimited. A switch (marketing, own domain) is 0 or 1. */
export interface DealGain {
  feature: DealFeature;
  has: number | null;
  gives: number | null;
}

export interface BetterDeal<T extends OfferedDeal> {
  offer: T;
  saving: number;
  more: DealGain[];
}

const UNLIMITED = Number.POSITIVE_INFINITY;
const limit = (value: Limit): number => (value.unlimited ? UNLIMITED : value.max);

/** Each thing as a number that compares: a switch is 0 or 1, unlimited is above every number. */
function measure(contents: DealContents): Record<DealFeature, number> {
  return {
    marketing: Number(contents.includesMarketing),
    websites: contents.websites,
    ownDomain: Number(contents.includesOwnDomain),
    customDesigns: contents.customDesigns,
    users: limit(contents.users),
    workspaces: limit(contents.workspaces),
    aiCredits: limit(contents.aiCredits),
    // Unlimited credits leave nothing to carry over, so nothing carried over can beat them.
    rollover: contents.aiCredits.unlimited ? UNLIMITED : contents.rollover.enabled ? (contents.rollover.cap ?? UNLIMITED) : 0,
    storageMb: limit(contents.storageMb),
  };
}

const shown = (value: number): number | null => (value === UNLIMITED ? null : value);

/**
 * The cheapest package that gives at least the same of everything and costs less; null when there
 * is none. One thing less, or the same price, is no better deal. Equal prices: the first in the
 * packages' own order.
 */
export function betterDeal<T extends OfferedDeal>(chosen: ChosenDeal, offers: readonly T[]): BetterDeal<T> | null {
  const has = measure(chosen.contents);
  let best: T | null = null;
  for (const offer of offers) {
    if (offer.packageId === chosen.packageId || offer.amount >= chosen.total) continue;
    const gives = measure(offer.contents);
    if (DEAL_FEATURES.some((feature) => gives[feature] < has[feature])) continue;
    if (!best || offer.amount < best.amount) best = offer;
  }
  if (!best) return null;
  const gives = measure(best.contents);
  const more = DEAL_FEATURES.filter((feature) => gives[feature] > has[feature] && !(feature === "rollover" && best.contents.aiCredits.unlimited)).map((feature) => ({ feature, has: shown(has[feature]), gives: shown(gives[feature]) }));
  return { offer: best, saving: chosen.total - best.amount, more };
}

const plus = (value: Limit, extra: number): Limit => (value.unlimited ? value : { unlimited: false, max: value.max + extra });

/** A package with what was added to it counted in. */
export const withExtras = (contents: DealContents, extras: { workspaces: number; websites: number; credits: number }): DealContents => ({
  ...contents,
  websites: contents.websites + extras.websites,
  workspaces: plus(contents.workspaces, extras.workspaces),
  aiCredits: plus(contents.aiCredits, extras.credits),
});
