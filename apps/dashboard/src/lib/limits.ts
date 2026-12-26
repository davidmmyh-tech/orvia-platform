import type { Me } from "./session";

/** A plan's storage is counted in megabytes; it is shown as a size ("5 GB"). */
export const MB = 1024 * 1024;

type Account = Me["accounts"][number];
export type CountedFeature = "users" | "workspaces";

/**
 * Why adding one more `feature` would be refused, from `me` (free-account.md): what is in use
 * has reached the limit, add-ons and gifts included. `limit` with a plan (more can be bought),
 * `no_plan` without one (the limit is what the last plan stated); null when it can be added.
 * The API checks again; this only decides which button shows. Pure.
 */
export function addBlockedBy(
  account: Account,
  feature: CountedFeature,
): "no_plan" | "limit" | null {
  const row = account.usage.features.find((f) => f.feature === feature);
  if (row?.limit.unlimited) return null;
  if (row && (row.used ?? 0) < (row.limit.max ?? 0)) return null;
  return account.plan === "none" ? "no_plan" : "limit";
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
  const percent =
    limitBytes === 0 ? 100 : Math.min(100, Math.round((usedBytes / limitBytes) * 100));
  return {
    usedBytes,
    limitBytes,
    leftBytes,
    percent,
    tone: leftBytes === 0 ? "error" : percent >= 80 ? "warn" : "default",
  };
}

/** The storage the workspace's account has left, for uploads; null when it has no limit. */
export function workspaceLeftBytes(me: Me, workspaceId: string): number | null {
  const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
  const account = me.accounts.find((a) => a.id === accountId);
  return account ? storageUse(account).leftBytes : null;
}
