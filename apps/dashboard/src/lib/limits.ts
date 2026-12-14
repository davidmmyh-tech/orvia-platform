import type { Me } from "./session";

type Account = Me["accounts"][number];
export type CountedFeature = "users" | "workspaces";

/**
 * Why adding one more `feature` would be refused, from `me` (trial-and-limits.md): `no_plan`, or
 * `limit` when what is in use has reached the limit, add-ons included; null when it can be added.
 * The API checks again; this only decides which button shows. Pure.
 */
export function addBlockedBy(
  account: Account,
  feature: CountedFeature,
): "no_plan" | "limit" | null {
  const row = account.usage.features.find((f) => f.feature === feature);
  if (!row?.limit) return "no_plan";
  if (row.limit.unlimited) return null;
  return (row.used ?? 0) >= (row.limit.max ?? 0) ? "limit" : null;
}

/** AI credits left now, this month's and packs together; null when unlimited. Pure. */
export function creditsLeft(account: Account): number | null {
  const { credits } = account.usage;
  return credits.unlimited ? null : credits.monthly + credits.packs;
}

/**
 * The account's file storage (files-and-storage.md): the bytes left (null when unlimited), and
 * how full it is, from 0 to 100. `tone` warns from 80% and is an error when nothing is left. Pure.
 */
export function storageUse(account: Account): {
  usedBytes: number;
  limitBytes: number | null;
  leftBytes: number | null;
  percent: number;
  tone: "default" | "warn" | "error";
} {
  const { usedBytes, limitBytes, unlimited } = account.usage.storage;
  if (unlimited || limitBytes === null)
    return { usedBytes, limitBytes: null, leftBytes: null, percent: 0, tone: "default" };
  const leftBytes = Math.max(0, limitBytes - usedBytes);
  const percent = limitBytes === 0 ? 100 : Math.min(100, Math.round((usedBytes / limitBytes) * 100));
  return { usedBytes, limitBytes, leftBytes, percent, tone: leftBytes === 0 ? "error" : percent >= 80 ? "warn" : "default" };
}

/** Work (anything the team does in a workspace) needs a plan: without one the account is read-only. Pure. */
export function canWork(account: Account): boolean {
  return account.plan !== "none";
}
