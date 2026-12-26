/**
 * Pure rules of an account's limits (free-account.md): which features are counted, where the
 * limits come from (a paying subscription, else the free account's), what add-ons and gifts add,
 * and storage sizes.
 */
import { type Limit, limitSchema } from "@orvistra/content";
import type { LimitFeature, SubscriptionStatus } from "@/generated/prisma/enums";

/** Every feature a plan limits, in the order the apps list them. */
export const LIMIT_FEATURES = ["users", "workspaces", "aiCredits", "storageMb"] as const satisfies readonly LimitFeature[];
/** A feature a plan limits. `customDesigns` shares the column type but is no limit: a count gifts add to. */
export type PlanFeature = (typeof LIMIT_FEATURES)[number];
export const isPlanFeature = (feature: LimitFeature): feature is PlanFeature => (LIMIT_FEATURES as readonly LimitFeature[]).includes(feature);

/** The features counted when something is added. AI credits are a balance instead (credit-rules.ts), and storage is measured in bytes (storageAllows). */
export type CountedFeature = "users" | "workspaces";

/**
 * What staff can give on top of a plan (gifts.md): every limit, and free custom designs
 * (sites/custom-designs.md). Credits are a balance, designs a count to spend; the rest raise the limit.
 */
export const GIFT_FEATURES = [...LIMIT_FEATURES, "customDesigns"] as const satisfies readonly LimitFeature[];
export type GiftFeature = (typeof GIFT_FEATURES)[number];
/** The limits that extras (add-ons bought, gifts) are added to. Credits are a balance instead. */
export type ExtraFeature = CountedFeature | "storageMb";
export const EXTRA_FEATURES = ["users", "workspaces", "storageMb"] as const satisfies readonly ExtraFeature[];

/**
 * What can be bought once and kept (add-ons-and-credits.md). Storage is not sold as an add-on: a
 * bigger plan has more. An extra workspace is a renewing line instead (billing/renewing-lines.md).
 */
export const ADD_ON_FEATURES = ["users", "aiCredits"] as const satisfies readonly LimitFeature[];
export type AddOnFeature = (typeof ADD_ON_FEATURES)[number];

/**
 * What a bought add-on or its payment can name: what is sold now, and workspaces, sold once and
 * for good until 2026-12-18. Those rows stay as history and no longer count.
 */
export const BOUGHT_ADD_ON_FEATURES = ["users", "workspaces", "aiCredits"] as const satisfies readonly LimitFeature[];
export type BoughtAddOnFeature = (typeof BOUGHT_ADD_ON_FEATURES)[number];

/** A bought add-on as read from the database: its feature is one that was sold (buying checks it), though the column could hold any limit. */
export const asBoughtAddOn = <T extends { feature: LimitFeature }>(row: T): Omit<T, "feature"> & { feature: BoughtAddOnFeature } => row as Omit<T, "feature"> & { feature: BoughtAddOnFeature };

export const BYTES_PER_MB = 1024 * 1024;

/** The one row of storage settings (files-and-storage.md, Settings). */
export const STORAGE_SETTING_ID = "storage";
/** MB every account has, with or without a plan, until staff set another number (decided 2026-12-15). */
export const DEFAULT_BASE_STORAGE_MB = 100;

/** A storage limit in bytes; null when unlimited. */
export const storageLimitBytes = (limit: Limit): number | null => (limit.unlimited ? null : limit.max * BYTES_PER_MB);

/** True while `usedBytes + addingBytes` stays within the storage limit (in MB). Unlimited never refuses. */
export const storageAllows = (limit: Limit, usedBytes: number, addingBytes: number): boolean => limit.unlimited || usedBytes + addingBytes <= limit.max * BYTES_PER_MB;

/** Whole MB in use, rounded up: a file of one byte uses 1 MB of the number shown. */
export const usedMb = (bytes: number): number => Math.ceil(bytes / BYTES_PER_MB);

export type Limits = Record<PlanFeature, Limit>;

/** Where an account's limits come from (free-account.md, Main flow): a paying subscription, or none (the free account). */
export type PlanSource = "subscription" | "none";
export const PLAN_SOURCES: readonly PlanSource[] = ["subscription", "none"];

/** The free account's one setting row (free-account.md). */
export const FREE_ACCOUNT_SETTING_ID = "product";

/** A subscription in these states gives its current period's limits; pending_payment does not. */
export const PAYING_STATUSES: readonly SubscriptionStatus[] = ["active", "past_due"];

/** A paying subscription, else none: the free account. */
export const planSource = (status: SubscriptionStatus | null): PlanSource => (status && PAYING_STATUSES.includes(status) ? "subscription" : "none");

/** True while `used + adding` stays within the limit. Unlimited never refuses. */
export const allows = (limit: Limit, used: number, adding = 1): boolean => limit.unlimited || used + adding <= limit.max;

/**
 * Limits as stored on a package version or a paid period. A missing or malformed one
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

/** How many workspaces an account with no plan keeps in use (owner, 2026-12-18); the others are locked until a plan returns. */
export const NO_PLAN_WORKSPACES = 1;
/** People in an account that never paid: its owner alone (decided 2026-12-21). */
export const FREE_USERS = 1;

/**
 * The limits of an account with no plan (free-account.md): one that never paid has its owner and
 * one workspace (decided 2026-12-21); one whose plan ended keeps the people its last paid period
 * stated (decided 2026-12-15) and one workspace (decided 2026-12-18). No monthly AI credits and no
 * plan storage: the base storage every account has, and credits given or bought, are added after.
 */
export const withoutPlan = (lastPaid: Limits | null): Limits => ({
  users: lastPaid?.users ?? { unlimited: false, max: FREE_USERS },
  workspaces: { unlimited: false, max: NO_PLAN_WORKSPACES },
  aiCredits: { unlimited: false, max: 0 },
  storageMb: { unlimited: false, max: 0 },
});

/** One stored override, or null when it does not parse. */
export function parseLimit(value: unknown): Limit | null {
  const parsed = limitSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The plan's limits with staff overrides in place of theirs. */
export const withOverrides = (base: Limits, overrides: Partial<Limits>): Limits => ({ ...base, ...overrides });

/**
 * People, workspaces and storage on top of the limit (after any override): add-ons bought, and
 * gifts from staff. 3 + 2 = 5. An unlimited feature stays unlimited. Credits, bought or given, are
 * a balance, not a limit.
 */
export function withAddOns(limits: Limits, extra: Partial<Record<ExtraFeature, number>>): Limits {
  const add = (feature: ExtraFeature): Limit => {
    const limit = limits[feature];
    return limit.unlimited ? limit : { unlimited: false, max: limit.max + (extra[feature] ?? 0) };
  };
  return { ...limits, users: add("users"), workspaces: add("workspaces"), storageMb: add("storageMb") };
}

/** Extra monthly credits paid for with the plan (billing/renewing-lines.md) join its allowance, after any override. Unlimited stays unlimited. */
export const withExtraCredits = (limits: Limits, extra: number): Limits =>
  limits.aiCredits.unlimited || extra === 0 ? limits : { ...limits, aiCredits: { unlimited: false, max: limits.aiCredits.max + extra } };
