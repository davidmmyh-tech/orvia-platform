import { type Limit, limitSchema } from "@orvia/content";
import type { LimitFeature, SubscriptionStatus } from "../../../../generated/prisma/enums";

/** Every feature a plan limits, in the order the apps list them. */
export const LIMIT_FEATURES = ["users", "workspaces", "aiCredits"] as const satisfies readonly LimitFeature[];

/** The features counted when something is added. AI credits are a balance instead (credit-rules.ts). */
export type CountedFeature = Exclude<LimitFeature, "aiCredits">;

export type Limits = Record<LimitFeature, Limit>;

/** Where an account's limits come from (trial-and-limits.md, Main flow). */
export type PlanSource = "subscription" | "trial" | "none";
export const PLAN_SOURCES: readonly PlanSource[] = ["subscription", "trial", "none"];

/** A subscription in these states gives its current period's limits; pending_payment does not. */
export const PAYING_STATUSES: readonly SubscriptionStatus[] = ["active", "past_due"];

export interface TrialWindow {
  endsAt: Date;
  replacedAt: Date | null;
}

/** The trial counts until its end, unless a first subscription payment replaced it. */
export const trialRunning = (trial: TrialWindow | null, now: Date): boolean => trial !== null && trial.replacedAt === null && trial.endsAt > now;

/** A paying subscription first, then a running trial, else nothing. */
/** A paying subscription, else a running trial, else none. */
export function planSource(status: SubscriptionStatus | null, trial: TrialWindow | null, now: Date): PlanSource {
  if (status && PAYING_STATUSES.includes(status)) return "subscription";
  return trialRunning(trial, now) ? "trial" : "none";
}

/** True while `used + adding` stays within the limit. Unlimited never refuses. */
export const allows = (limit: Limit, used: number, adding = 1): boolean => limit.unlimited || used + adding <= limit.max;

/**
 * Limits as stored on a package version, a paid period or a trial. A missing or malformed one
 * reads as 0, so a bad row refuses rather than grants.
 */
export function parseLimits(value: unknown): Limits {
  const source = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    LIMIT_FEATURES.map((feature) => {
      const parsed = limitSchema.safeParse(source[feature]);
      return [feature, parsed.success ? parsed.data : { unlimited: false, max: 0 }];
    }),
  ) as Limits;
}

/** One stored override, or null when it does not parse. */
export function parseLimit(value: unknown): Limit | null {
  const parsed = limitSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The plan's limits with staff overrides in place of theirs. */
export const withOverrides = (base: Limits, overrides: Partial<Limits>): Limits => ({ ...base, ...overrides });

/**
 * People and workspaces bought as add-ons, on top of the limit (after any override): 3 + 2 = 5.
 * An unlimited feature stays unlimited. Credit packs are a balance, not a limit.
 */
export function withAddOns(limits: Limits, extra: Partial<Record<CountedFeature, number>>): Limits {
  const add = (feature: CountedFeature): Limit => {
    const limit = limits[feature];
    return limit.unlimited ? limit : { unlimited: false, max: limit.max + (extra[feature] ?? 0) };
  };
  return { ...limits, users: add("users"), workspaces: add("workspaces") };
}
