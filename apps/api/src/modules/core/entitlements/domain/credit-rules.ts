/**
 * AI credit rules (add-ons-and-credits.md, AI credits): pure, so each is tested on its own.
 * Two balances: the monthly one, reset to the allowance each month, and packs, which never expire.
 */


export interface Balances {
  monthly: number;
  packs: number;
}

export interface Rollover {
  enabled: boolean;
  cap: number | null;
}

const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** The anchor's day of the month in a given month, at the anchor's time; the last day in shorter months. */
function onAnchorDay(anchor: Date, year: number, month: number): Date {
  const day = Math.min(anchor.getUTCDate(), lastDayOf(year, month));
  return new Date(Date.UTC(year, month, day, anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
}

/** The first reset after `after`: on the anchor's day of the month (31 Jan → 28 Feb → 31 Mar). */
export function nextResetAfter(anchor: Date, after: Date): Date {
  let year = after.getUTCFullYear();
  let month = after.getUTCMonth();
  for (;;) {
    const candidate = onAnchorDay(anchor, year, month);
    if (candidate > after) return candidate;
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
}

/**
 * The monthly balance after a reset: the allowance, never added to what is left, plus what rollover
 * carries (at most its cap). Unlimited (null) keeps no monthly count. Packs are never touched.
 */
export function monthlyAfterReset(allowance: number | null, before: number, rollover: Rollover | null): { monthly: number; carried: number } {
  if (allowance === null) return { monthly: 0, carried: 0 };
  const carried = rollover?.enabled ? Math.min(before, rollover.cap ?? before) : 0;
  return { monthly: allowance + carried, carried };
}

/**
 * The monthly balance when a month was granted under the period before (the hourly reset ran before
 * the renewal did) and the new period's allowance is another: the difference is added, or taken
 * back down to zero at most. Unlimited (null) keeps no monthly count.
 */
export const monthlyAfterRenewal = (monthly: number, granted: number | null, allowance: number | null): number => (allowance === null ? 0 : Math.max(0, monthly + allowance - (granted ?? 0)));

/**
 * Takes `amount` from the monthly balance first, then packs. Null when both together are short.
 * Unlimited monthly credits take nothing.
 */
export function spend(balances: Balances, amount: number, unlimited: boolean): (Balances & { fromMonthly: number; fromPacks: number }) | null {
  if (unlimited) return { ...balances, fromMonthly: 0, fromPacks: 0 };
  if (balances.monthly + balances.packs < amount) return null;
  const fromMonthly = Math.min(balances.monthly, amount);
  const fromPacks = amount - fromMonthly;
  return { monthly: balances.monthly - fromMonthly, packs: balances.packs - fromPacks, fromMonthly, fromPacks };
}

/**
 * Gives back the unused part of a hold: to packs first, up to what the hold took from them, then to
 * the monthly balance.
 */
export function giveBack(balances: Balances, amount: number, fromPacks: number): Balances & { toMonthly: number; toPacks: number } {
  const toPacks = Math.min(amount, fromPacks);
  const toMonthly = amount - toPacks;
  return { monthly: balances.monthly + toMonthly, packs: balances.packs + toPacks, toMonthly, toPacks };
}

/** The share of the monthly allowance at which what is left counts as low (the storage bar warns at the same fifth). */
export const LOW_CREDITS_SHARE = 0.2;

/** Whether an account should be told how to get more credits: both balances together, against the monthly allowance (null: unlimited, never low). With no allowance, only when nothing is left. */
export const creditsLow = ({ monthly, packs }: Balances, allowance: number | null): boolean => allowance !== null && monthly + packs <= allowance * LOW_CREDITS_SHARE;

/** A refunded pack takes back what is left of it: never more than the pack balance holds. */
export const packTakenBack = (packs: number, bought: number): number => Math.min(packs, bought);
