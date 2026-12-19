import type { SubscriptionChoice, SubscriptionQuote } from "../../shared/billing.service";

/** Mirrors the API's bound on slots in a first purchase (`MAX_FIRST_SLOTS`); the API still checks. */
export const MAX_SLOTS = 50;

/** What the owner chose next to the plan: slots of each kind, and the workspaces to keep first (null: the oldest). */
export type Extras = { workspaces: number; websites: number; keep: string[] | null };
export const NO_EXTRAS: Extras = { workspaces: 0, websites: 0, keep: null };

/** A typed number of slots, kept inside what a purchase takes. Pure. */
export const slotCount = (value: number): number =>
  Number.isFinite(value) ? Math.min(MAX_SLOTS, Math.max(0, Math.trunc(value))) : 0;

/** The request for a package, a period and the extras. Nothing extra is sent when none was chosen. Pure. */
export function choiceOf(
  packageId: string,
  period: SubscriptionChoice["period"],
  extras: Extras,
): SubscriptionChoice {
  const lines =
    extras.workspaces + extras.websites > 0
      ? { lines: { workspaces: extras.workspaces, websites: extras.websites } }
      : {};
  return { packageId, period, ...lines, ...(extras.keep ? { keepWorkspaceIds: extras.keep } : {}) };
}

/**
 * The workspaces to keep after ticking or unticking one: those the quote says stay, with this one
 * added or taken out. The API decides who really stays (kept first, then the oldest). Pure.
 */
export function keepAfter(quote: SubscriptionQuote, workspaceId: string, keep: boolean): string[] {
  const staying = quote.workspaces.filter((w) => w.stays && w.id !== workspaceId).map((w) => w.id);
  return keep ? [...staying, workspaceId] : staying;
}
