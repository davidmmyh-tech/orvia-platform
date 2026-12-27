import { PERIOD_MONTHS } from "@orvistra/content";
import type { BillingPeriod, Currency, SubscriptionStatus } from "@/generated/prisma/enums";

/** Egypt only (plan 14): every price and payment is in EGP. The one value is @orvistra/content's. */
export { CURRENCY } from "@orvistra/content";

/**
 * Billing rules with no database (docs/features/billing/subscriptions-and-payments.md). The
 * subscription service applies them; each is tested on its own.
 */

/** Every move a subscription can make, and the states it may start from (States). */
export const TRANSITIONS = {
  /** The first payment is confirmed. */
  activate: { from: ["pending_payment"], to: "active" },
  /** The first payment failed, or was not confirmed in 24 hours. */
  firstPaymentFailed: { from: ["pending_payment"], to: "canceled" },
  /** The next period was paid and the current one ended: the next period starts. */
  renew: { from: ["active", "past_due"], to: "active" },
  /** The period ended and the next one was not paid (plan 13: no grace). */
  renewalUnpaid: { from: ["active"], to: "canceled" },
  /** The period ended with cancel-at-period-end, or its package ended with no replacement. */
  endAtPeriodEnd: { from: ["active"], to: "canceled" },
  /** A refund, a lost chargeback or the account's deletion. */
  cancelNow: { from: ["pending_payment", "active", "past_due"], to: "canceled" },
  /** The owner's own changes, which keep the state. */
  scheduleChange: { from: ["active"], to: "active" },
  cancelAtPeriodEnd: { from: ["active"], to: "active" },
  resume: { from: ["active"], to: "active" },
} as const satisfies Record<string, { from: readonly SubscriptionStatus[]; to: SubscriptionStatus }>;

export type Transition = keyof typeof TRANSITIONS;

/**
 * What a period staff gave (given-plans.md) is written down as in place of a payment provider: a
 * charge of 0 that no provider took. It has no receipt and is in no list of payments or number.
 */
export const GIVEN = { name: "staff", simulated: false } as const;

/** The states a subscription counts as live in: one per account. */
export const LIVE_STATUSES = ["pending_payment", "active", "past_due"] as const satisfies readonly SubscriptionStatus[];

export function canMove(transition: Transition, from: SubscriptionStatus): boolean {
  return (TRANSITIONS[transition].from as readonly SubscriptionStatus[]).includes(from);
}

/**
 * The end of a period that starts at `start`: the same day and time, `months` later, in UTC. A
 * day the month lacks becomes its last day (31 January + 1 month = 28 or 29 February).
 */
export function periodEnd(start: Date, period: BillingPeriod): Date {
  const months = PERIOD_MONTHS[period];
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCFullYear(year, month, Math.min(start.getUTCDate(), lastDay));
  return end;
}

/**
 * The dates a period paid ahead will cover (plan 13): it starts when the current period ends.
 * Null once its subscription has no current period to follow.
 */
export function paidAheadDates(currentEndsAt: Date | null, period: BillingPeriod): { startsAt: Date; endsAt: Date } | null {
  return currentEndsAt ? { startsAt: currentEndsAt, endsAt: periodEnd(currentEndsAt, period) } : null;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a payment may stay pending before it fails (a first one cancels its subscription). */
export const PENDING_LIMIT_MS = DAY_MS;
/** How long a provider's checkout page takes payment: an hour less than PENDING_LIMIT_MS, so nothing is paid on a payment we gave up on. */
export const CHECKOUT_MINUTES = (PENDING_LIMIT_MS - 60 * 60 * 1000) / 60_000;
/** A payment pending this long is checked with its provider (Reconciliation). */
export const RECONCILE_AFTER_MS = 30 * 60 * 1000;
/** Days before a period ends on which the owner is reminded to pay the next one, earliest first (plan 13). */
export const REMINDER_DAYS = [7, 1] as const;

/**
 * The reminder due now for a period ending at `endsAt`, given how many were sent during it: its
 * index in REMINDER_DAYS, or null. Only the latest due one is sent, so a late job never sends two.
 */
export function reminderDue(endsAt: Date, now: Date, sent: number): number | null {
  if (now >= endsAt) return null;
  let due: number | null = null;
  REMINDER_DAYS.forEach((days, index) => {
    if (now.getTime() >= endsAt.getTime() - days * DAY_MS) due = index;
  });
  return due !== null && due >= sent ? due : null;
}

/**
 * Whether a period's end is close enough to say so loudly: from the day the first reminder goes
 * out. Before it, billing states the date and nothing more.
 */
export const endsSoon = (endsAt: Date, now: Date): boolean => now.getTime() >= endsAt.getTime() - REMINDER_DAYS[0] * DAY_MS;

/** Receipt numbers run in sequence per year: 2026-000001. */
export function receiptNumber(year: number, sequence: number): string {
  return `${year}-${String(sequence).padStart(6, "0")}`;
}

/** What is left to refund of a payment after earlier refunds. */
export function refundable(paid: number, refunded: number[]): number {
  return Math.max(0, paid - refunded.reduce((sum, amount) => sum + amount, 0));
}

/** How much of a period has passed, 0 to 1: staff see it beside a refund request. */
export function periodUsed(startsAt: Date, endsAt: Date, now: Date): number {
  const total = endsAt.getTime() - startsAt.getTime();
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - startsAt.getTime()) / total));
}

/** Limits as stored on a version or a period; compared to tell the owner a renewal changes. */
export function sameTerms(a: { amount: number; currency: Currency; limits: unknown; rolloverEnabled: boolean; rolloverCap: number | null }, b: typeof a): boolean {
  return a.amount === b.amount && a.currency === b.currency && a.rolloverEnabled === b.rolloverEnabled && a.rolloverCap === b.rolloverCap && stable(a.limits) === stable(b.limits);
}

const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, inner: unknown) => (inner && typeof inner === "object" && !Array.isArray(inner) ? Object.fromEntries(Object.entries(inner).sort(([x], [y]) => x.localeCompare(y))) : inner));
