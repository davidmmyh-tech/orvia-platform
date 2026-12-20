import type { OrderPaymentState } from "@/generated/prisma/enums";

/**
 * Paying a store online (docs/features/commerce/online-payment.md). Pure: no database, no clock.
 * The gateway is the only truth about a payment: its signed message, or its answer when we ask it
 * with the store's keys. Never the shopper's return to the store.
 */

/** How long an online order holds its stock while the shopper pays. Not paid by then, it ends. */
export const ONLINE_HOLD_MINUTES = 30;
/** How far back the daily comparison asks the gateway about payments, for messages that never came. */
export const RECONCILE_DAYS = 3;
/** The longest value of one key field the merchant types. */
export const GATEWAY_KEY_MAX = 500;

/** What we asked the gateway to take. */
export interface AskedPayment {
  id: string;
  storeId: string;
  orderId: string;
  amount: number;
  currency: string;
}

/** What the gateway says about it. */
export interface ToldPayment {
  paymentId: string;
  storeId: string;
  orderId: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded";
}

/** A message or answer is about the payment we asked for only when every id and the money match: anything else marks nothing. */
export const sameAsAsked = (asked: AskedPayment, told: ToldPayment): boolean =>
  told.paymentId === asked.id && told.storeId === asked.storeId && told.orderId === asked.orderId && told.amount === asked.amount && told.currency.toUpperCase() === asked.currency.toUpperCase();

/**
 * What to do to our payment for what the gateway says, in order. `late_paid`: paid after its
 * order ended (the hold ran out first): it is marked paid so the merchant sees money to give back.
 */
export type PaymentStep = "paid" | "failed" | "refunded" | "late_paid";

export function stepsOf(state: OrderPaymentState, told: ToldPayment["status"]): PaymentStep[] {
  const waiting = state === "starting" || state === "pending";
  if (waiting) {
    if (told === "paid") return ["paid"];
    if (told === "failed") return ["failed"];
    // Paid and refunded before we heard either: both happened.
    if (told === "refunded") return ["paid", "refunded"];
    return [];
  }
  if (state === "paid") return told === "refunded" ? ["refunded"] : [];
  if (state === "expired" || state === "failed") return told === "paid" ? ["late_paid"] : [];
  return [];
}

/** The keys as typed, checked against the gateway's fields: every field once, each a non-empty string within bounds. Null: they do not fit. */
export function readKeys(fields: readonly { name: string }[], typed: Record<string, unknown>): Record<string, string> | null {
  const names = fields.map((field) => field.name);
  if (Object.keys(typed).some((name) => !names.includes(name))) return null;
  const keys: Record<string, string> = {};
  for (const name of names) {
    const value = typed[name];
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > GATEWAY_KEY_MAX) return null;
    keys[name] = trimmed;
  }
  return keys;
}
