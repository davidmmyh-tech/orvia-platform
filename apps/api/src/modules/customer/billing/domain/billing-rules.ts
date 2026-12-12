import { PERIOD_MONTHS, regionForCountry } from "@orvia/content";
import type { BillingPeriod, Currency, PriceRegion, SubscriptionStatus } from "../../../../generated/prisma/enums";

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
  /** A renewal (or a retry of one) was paid: the next period starts. */
  renew: { from: ["active", "past_due"], to: "active" },
  /** A renewal charge failed: retries follow. */
  renewalFailed: { from: ["active", "past_due"], to: "past_due" },
  /** The last retry failed. */
  retriesExhausted: { from: ["past_due"], to: "canceled" },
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

/** Days after a failed renewal's period end on which it is charged again; after the last, it is canceled. */
export const RETRY_DAYS = [1, 3, 7] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * After a failed renewal charge: when to try again, or null when the failure was the last try.
 * `retriesSoFar`: failed tries before this one, the first renewal charge included.
 */
export function nextRetryAt(periodEndedAt: Date, retriesSoFar: number): Date | null {
  const day = RETRY_DAYS[retriesSoFar];
  return day === undefined ? null : new Date(periodEndedAt.getTime() + day * DAY_MS);
}

/** How long a first payment may stay pending before the subscription is canceled. */
export const PENDING_LIMIT_MS = DAY_MS;
/** A payment pending this long is checked with its provider (Reconciliation). */
export const RECONCILE_AFTER_MS = 30 * 60 * 1000;
/** The owner is told this long before a renewal that changes. */
export const NOTICE_BEFORE_MS = 7 * DAY_MS;

/** The billing country picks the region, and so the currency, the price and the payment slot. */
export function regionOf(billingCountry: string): PriceRegion {
  return regionForCountry(billingCountry);
}

export const REGION_CURRENCY: Record<PriceRegion, Currency> = { egypt: "EGP", global: "USD" };

/** On an Egypt payment, a card issued elsewhere is refused (Regional pricing protection). */
export function cardFitsRegion(region: PriceRegion, cardCountry: string): boolean {
  return region !== "egypt" || cardCountry.toUpperCase() === "EG";
}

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
