/**
 * Pure rules of renewing lines (docs/features/billing/renewing-lines.md): what a line costs for a
 * period and for the days left of one, when one can be bought, and which workspaces keep their
 * place when an account has more than it pays for. No database and no clock of their own.
 */
import { MAX_CREDIT_BLOCKS, MAX_EXTRA_WORKSPACES, PERIOD_MONTHS } from "@orvistra/content";
import type { BillingPeriod, LineFeature, SubscriptionStatus } from "@/generated/prisma/enums";
import { parsePriceList, type UnitPrice } from "../add-ons/add-on-rules";

/**
 * Lines that are a place something takes: a workspace, or a workspace's website. They can be free,
 * be bought inside a period, and are what the renewal list ticks.
 */
export const SLOT_FEATURES = ["workspaces", "websites"] as const satisfies readonly LineFeature[];
export type SlotFeature = (typeof SLOT_FEATURES)[number];

/**
 * What a line can pay for, in the order the bill lists them. `aiCredits` is one block of extra
 * credits every month: nothing "uses" it, and it changes only from the next period.
 */
export const LINE_FEATURES = [...SLOT_FEATURES, "aiCredits"] as const satisfies readonly LineFeature[];

/** The price of one month; null: not sold. */
export type LinePrices = Record<LineFeature, UnitPrice>;

export const parseLinePrices = (value: unknown): LinePrices => parsePriceList(LINE_FEATURES, value);

/** What staff sell as lines: the monthly prices, and the credits in one block. */
export interface LineTerms {
  prices: LinePrices;
  /** Null: blocks are not sold. */
  creditBlockSize: number | null;
}

/** The setting's columns `lineTerms` reads. */
export const LINE_TERMS_SELECT = { linePrices: true, creditBlockSize: true } as const;

/** The stored setting as every charge reads it: a block price with no size sells nothing, so it reads as not sold. */
export function lineTerms(setting: { linePrices: unknown; creditBlockSize: number | null } | null): LineTerms {
  const prices = parseLinePrices(setting?.linePrices);
  const creditBlockSize = setting?.creditBlockSize ?? null;
  return { prices: creditBlockSize === null ? { ...prices, aiCredits: null } : prices, creditBlockSize };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A line for a whole period: the monthly price times the period's months. Never a float. */
export const lineTotal = (monthlyPrice: number, period: BillingPeriod): number => monthlyPrice * PERIOD_MONTHS[period];

export interface DaysLeftCharge {
  /** Smallest unit, rounded up. */
  amount: number;
  /** The days charged: the day of buying counts whole. */
  days: number;
  /** The days in the whole period. */
  ofDays: number;
}

/**
 * A line bought inside a paid period: the period's price for the days left of it, rounded up.
 * The day of buying counts whole, so the last day still costs one day; never more than the
 * whole period.
 */
export function daysLeftCharge(input: { monthlyPrice: number; period: BillingPeriod; startsAt: Date; endsAt: Date; now: Date }): DaysLeftCharge {
  const ofDays = Math.max(1, Math.round((input.endsAt.getTime() - input.startsAt.getTime()) / DAY_MS));
  const days = Math.min(ofDays, Math.max(1, Math.ceil((input.endsAt.getTime() - input.now.getTime()) / DAY_MS)));
  return { amount: Math.ceil((lineTotal(input.monthlyPrice, input.period) * days) / ofDays), days, ofDays };
}

/** A renewal's one charge: the plan and every line that renews, each at its monthly price for the period. */
export const renewalTotal = (planAmount: number, monthlyPrices: readonly number[], period: BillingPeriod): number => monthlyPrices.reduce((sum, price) => sum + lineTotal(price, period), planAmount);

/** The most slots of one kind a first purchase may include. */
export const MAX_FIRST_SLOTS = MAX_EXTRA_WORKSPACES;
/** The most blocks of extra monthly credits a plan may have. */
export { MAX_CREDIT_BLOCKS };

/**
 * Why a first purchase cannot include a kind of line: the package has no bound on what it adds
 * to, or staff set no price. Null: it can.
 */
export const firstLineRefusal = (monthlyPrice: number | null, unlimited: boolean): Extract<LineRefusal, "unlimited" | "not_sold"> | null => (unlimited ? "unlimited" : monthlyPrice === null ? "not_sold" : null);

export const LINE_REFUSALS = ["no_subscription", "past_due", "ending", "next_period_paid", "unlimited", "not_sold"] as const;
export type LineRefusal = (typeof LINE_REFUSALS)[number];

/** Why the next period's credit blocks cannot be changed: a line's reasons, or that period's payment waits for its provider at the terms it was opened with. */
export const CREDIT_REFUSALS = [...LINE_REFUSALS, "next_period_pending"] as const;
export type CreditRefusal = (typeof CREDIT_REFUSALS)[number];

/** Why the owner cannot change the next period's credit blocks; null when they can. `monthlyPrice`: a block's, null when none are sold. */
export const creditRefusal = (subscription: Parameters<typeof lineRefusal>[0], monthlyPrice: number | null, { unlimited, paymentWaiting }: { unlimited: boolean; paymentWaiting: boolean }): CreditRefusal | null => {
  const refused = lineRefusal(subscription, monthlyPrice, unlimited);
  // What was decided first says it best: a paid period, then one being paid, then what is sold.
  if (paymentWaiting && (refused === null || refused === "unlimited" || refused === "not_sold")) return "next_period_pending";
  return refused;
};

/**
 * A line is bought only on a healthy subscription: a renewal that is failing, or a subscription set
 * to end, would sell days that may never be honoured. With no plan nothing is bought. Once the next period is paid its list is fixed, so nothing is added until it
 * starts. `unlimited`: the plan already has no bound on what the line adds to.
 */
export function lineRefusal(subscription: { status: SubscriptionStatus; cancelAtPeriodEnd: boolean; nextPeriodPaid?: boolean } | null, monthlyPrice: number | null, unlimited = false): LineRefusal | null {
  if (!subscription || subscription.status === "pending_payment" || subscription.status === "canceled") return "no_subscription";
  if (subscription.status === "past_due") return "past_due";
  if (subscription.cancelAtPeriodEnd) return "ending";
  if (subscription.nextPeriodPaid) return "next_period_paid";
  if (unlimited) return "unlimited";
  return monthlyPrice === null ? "not_sold" : null;
}

/**
 * Who uses each slot, for the bill: `holders` in the order they took their place (oldest first),
 * the first `covered` of them are the plan's, the next ones use the slots one each, and a slot
 * left over is free (null). A slot is not tied to a holder in the database; this is how the bill
 * names them.
 */
export function slotUsers<T>(holders: readonly T[], covered: number, slots: number): (T | null)[] {
  const extra = holders.slice(Math.max(0, covered));
  return Array.from({ length: slots }, (_, i) => extra[i] ?? null);
}

export interface Holder {
  id: string;
  /** When it took its place: a workspace's creation, or its website being switched on. */
  since: Date;
  /** The owner's renewal list. */
  keep: boolean;
}

/**
 * Which holders keep their place when there is room for only `room` of them (null: no bound).
 * The ones the owner let go lose theirs first, then the newest: the oldest stay. The same rule
 * settles workspaces (the rest are locked) and websites (the rest are switched off).
 */
export function whoStays(holders: readonly Holder[], room: number | null): { stay: string[]; leave: string[] } {
  const ordered = [...holders].sort((a, b) => Number(b.keep) - Number(a.keep) || a.since.getTime() - b.since.getTime() || a.id.localeCompare(b.id));
  const cut = room === null ? ordered.length : Math.max(0, room);
  return { stay: ordered.slice(0, cut).map((h) => h.id), leave: ordered.slice(cut).map((h) => h.id) };
}

/**
 * How many slots of one kind a renewal charges. The owner wants room for what they kept plus the
 * free slots they have; what the next package covers needs no slot (a bigger package drops the
 * slots it makes unnecessary); and never more than the owner ticked, so nobody is charged for a
 * line they stopped (a smaller package then leaves some without a place).
 */
export function slotsToRenew(input: { ticked: number; kept: number; free: number; covered: number }): number {
  return Math.max(0, Math.min(input.ticked, input.kept + input.free - input.covered));
}

/**
 * Whether adding blocks to a small package undercuts the next one up: the fewest blocks that reach
 * its credits, and what the package and they cost for the period. Null when nothing is undercut.
 * A warning for staff, never a refusal (renewing-lines.md, Extra credits).
 */
export function undercut(
  small: { credits: number; amount: number },
  next: { credits: number; amount: number },
  block: { credits: number; monthlyPrice: number },
  period: BillingPeriod,
): { blocks: number; amount: number } | null {
  if (next.credits <= small.credits) return null;
  const blocks = Math.ceil((next.credits - small.credits) / block.credits);
  if (blocks > MAX_CREDIT_BLOCKS) return null;
  const amount = renewalTotal(small.amount, Array<number>(blocks).fill(block.monthlyPrice), period);
  return amount < next.amount ? { blocks, amount } : null;
}

/** Slots nobody uses now: what is paid for beyond the holders the plan does not cover. */
export const freeSlots = (slots: number, holders: number, covered: number): number => Math.max(0, slots - Math.max(0, holders - covered));
