/**
 * A package, a period and extras chosen on the landing or on "Customize your plan", carried as
 * `?plan=<key>&period=<period>&workspaces=<n>&websites=<n>&blocks=<n>` through sign-up or
 * sign-in to paying (sign-up-and-sign-in.md, A plan chosen first). Never a price: the API answers every amount. The
 * key's form mirrors the API's package key rule (core/packages/domain/package-rules.ts,
 * KEY_PATTERN); the API checks again, and it alone says what is on sale.
 */
import {
  type BillingPeriod,
  billingPeriods,
  MAX_CREDIT_BLOCKS,
  MAX_EXTRA_WORKSPACES,
} from "@orvistra/content";

export type ChosenPlan = {
  packageKey: string;
  period: BillingPeriod;
  /** Left out: none, as an answer of the API may. */
  workspaces?: number;
  websites?: number;
  /** Blocks of extra monthly credits. */
  creditBlocks?: number;
};

const KEY = /^[a-z0-9-]{1,40}$/;

/** A count from the address: a whole number up to `max`. Anything else was not chosen with us, so it is none. */
const count = (value: unknown, max: number): number => {
  const number = typeof value === "string" && /^\d{1,3}$/.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= 0 && number <= max
    ? number
    : 0;
};

/** The choice in a page's search, or nothing when the package or the period is missing or malformed. */
export function readChosenPlan(search: Record<string, unknown>): ChosenPlan | undefined {
  const { plan, period } = search;
  if (typeof plan !== "string" || !KEY.test(plan)) return undefined;
  if (!billingPeriods.includes(period as BillingPeriod)) return undefined;
  return {
    packageKey: plan,
    period: period as BillingPeriod,
    workspaces: count(search.workspaces, MAX_EXTRA_WORKSPACES),
    websites: count(search.websites, MAX_EXTRA_WORKSPACES),
    creditBlocks: count(search.blocks, MAX_CREDIT_BLOCKS),
  };
}

export type ChosenPlanSearch = { plan?: string; period?: BillingPeriod; workspaces?: number; websites?: number; blocks?: number };

/** The search that carries a choice, for a link or a redirect. Extras not chosen are left out. */
export const chosenPlanSearch = (
  chosen: ChosenPlan | undefined,
): ChosenPlanSearch =>
  chosen
    ? {
        plan: chosen.packageKey,
        period: chosen.period,
        ...(chosen.workspaces ? { workspaces: chosen.workspaces } : {}),
        ...(chosen.websites ? { websites: chosen.websites } : {}),
        ...(chosen.creditBlocks ? { blocks: chosen.creditBlocks } : {}),
      }
    : {};
