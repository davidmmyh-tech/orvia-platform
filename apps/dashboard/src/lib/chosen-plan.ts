/**
 * A package and period chosen on the landing's pricing cards, carried as `?plan=<key>&period=<period>`
 * through sign-up to the plans page (sign-up-and-sign-in.md, A plan chosen first). The key's form
 * mirrors the API's package key rule (core/packages/domain/package-rules.ts, KEY_PATTERN); the API
 * checks again, and the plans page alone says whether it is on sale.
 */
import { type BillingPeriod, billingPeriods } from "@orvistra/content";

export type ChosenPlan = { packageKey: string; period: BillingPeriod };

const KEY = /^[a-z0-9-]{1,40}$/;

/** The choice in a page's search, or nothing when either half is missing or malformed. */
export function readChosenPlan(search: Record<string, unknown>): ChosenPlan | undefined {
  const { plan, period } = search;
  if (typeof plan !== "string" || !KEY.test(plan)) return undefined;
  if (!billingPeriods.includes(period as BillingPeriod)) return undefined;
  return { packageKey: plan, period: period as BillingPeriod };
}

/** The search that carries a choice, for a link or a redirect. */
export const chosenPlanSearch = (
  chosen: ChosenPlan | undefined,
): { plan?: string; period?: BillingPeriod } =>
  chosen ? { plan: chosen.packageKey, period: chosen.period } : {};
