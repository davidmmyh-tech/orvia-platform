/**
 * A store's discounts (docs/features/commerce/discounts.md): what one takes off a cart, which of
 * those that fit saves the shopper the most, where one stands in time, and when it starts and
 * ends on the store's clock. Pure: no database, no clock of its own.
 */
import { textOf } from "./catalog-rules";
import type { OrderDiscountDto } from "./discounts.dto";
import { addDays, dayOf, startOf } from "./sales-rules";

export const DISCOUNT_BOUNDS = {
  /** A code: letters, digits, `-` and `_`, upper-cased. */
  codeMin: 3,
  codeMax: 32,
  name: 60,
  percentMax: 100,
  /** The most a fixed amount or a minimum can be, in minor units. */
  amountMax: 100_000_000,
  usageLimitMax: 1_000_000,
  /** The longest a discount runs, in the store's days; none: no end. */
  daysMax: 366,
  products: 100,
  /** A store's discounts in all, ended ones included. */
  perStore: 200,
} as const;

const CODE = new RegExp(`^[A-Z0-9_-]{${DISCOUNT_BOUNDS.codeMin},${DISCOUNT_BOUNDS.codeMax}}$`);
/** A code as it is kept and compared: trimmed and upper case. A shopper's `save10` is `SAVE10`. */
export const normalCode = (typed: string): string => typed.trim().toUpperCase();
export const isCode = (code: string): boolean => CODE.test(code);

export type DiscountKind = "code" | "automatic";
export type DiscountValueKind = "percent" | "fixed";
export type DiscountTarget = "order" | "products";

/** What decides the amount: enough of a discount to price a cart with. */
export interface DiscountRule {
  id: string;
  kind: DiscountKind;
  valueKind: DiscountValueKind;
  value: number;
  target: DiscountTarget;
  productIds: readonly string[];
  minimumSubtotal: number | null;
}

/** A cart's or an order's line, as a discount sees it. */
export interface DiscountLine {
  productId: string;
  unitPrice: number;
  quantity: number;
}

/**
 * What a discount on products takes off one piece. A share is rounded down to the whole minor
 * unit, so the store never gives more than it said; a fixed amount never takes a piece below zero.
 */
export const unitOff = (rule: Pick<DiscountRule, "valueKind" | "value">, unitPrice: number): number =>
  rule.valueKind === "percent" ? Math.floor((unitPrice * rule.value) / 100) : Math.min(rule.value, unitPrice);

/** Whether a cart's products reach the discount's minimum. Measured before any discount. */
export const meetsMinimum = (rule: Pick<DiscountRule, "minimumSubtotal">, subtotal: number): boolean => rule.minimumSubtotal === null || subtotal >= rule.minimumSubtotal;

/**
 * What a discount takes off these lines, in minor units, whatever its minimum: on products, each
 * piece of the products it names; on the order, a share of the subtotal or an amount, never more
 * than the subtotal.
 */
export function amountOf(rule: DiscountRule, lines: readonly DiscountLine[], subtotal: number): number {
  if (rule.target === "products") {
    const on = new Set(rule.productIds);
    return lines.reduce((sum, line) => sum + (on.has(line.productId) ? unitOff(rule, line.unitPrice) * line.quantity : 0), 0);
  }
  return rule.valueKind === "percent" ? Math.floor((subtotal * rule.value) / 100) : Math.min(rule.value, subtotal);
}

/**
 * Of the discounts that fit this cart, the one that saves the shopper the most (owner,
 * 2026-12-20). Equal savings go to a code, so the code the shopper typed is the one they see
 * used; then to the first given. Null: none takes anything off.
 */
export function bestOf<R extends DiscountRule>(rules: readonly R[], lines: readonly DiscountLine[], subtotal: number): { rule: R; amount: number } | null {
  let best: { rule: R; amount: number } | null = null;
  for (const rule of rules) {
    if (!meetsMinimum(rule, subtotal)) continue;
    const amount = amountOf(rule, lines, subtotal);
    if (amount <= 0) continue;
    if (best === null || amount > best.amount || (amount === best.amount && rule.kind === "code" && best.rule.kind !== "code")) best = { rule, amount };
  }
  return best;
}

/**
 * The best automatic discount on one product, for the price its pages show. A code is never
 * shown on a page, and a discount with a minimum is not either: its price depends on the cart.
 */
export function pageDiscount<R extends DiscountRule>(rules: readonly R[], productId: string, unitPrice: number): number {
  return rules.reduce((most, rule) => (rule.kind === "automatic" && rule.target === "products" && rule.minimumSubtotal === null && rule.productIds.includes(productId) ? Math.max(most, unitOff(rule, unitPrice)) : most), 0);
}

export type DiscountState = "scheduled" | "active" | "ended" | "used_up";

interface Timing {
  startsAt: Date;
  endsAt: Date | null;
  endedAt: Date | null;
  usageLimit: number | null;
  used: number;
}

/** Where a discount stands at `now`. Ended wins over used up: an ended discount is over whatever its count. */
export function stateOf(discount: Timing, now: Date): DiscountState {
  if (discount.endedAt !== null || (discount.endsAt !== null && discount.endsAt <= now)) return "ended";
  if (discount.startsAt > now) return "scheduled";
  if (discount.usageLimit !== null && discount.used >= discount.usageLimit) return "used_up";
  return "active";
}

/**
 * When a discount runs, on the store's clock: from now, or from the start of a day; for a number
 * of whole days, ending at midnight the store's time, or with no end. Null: the day is past.
 */
export function windowOf(now: Date, zone: string, startsOn: string | null, days: number | null): { startsAt: Date; endsAt: Date | null } | null {
  const today = dayOf(now, zone);
  if (startsOn !== null && startsOn < today) return null;
  const first = startsOn ?? today;
  const startsAt = startsOn === null || startsOn === today ? now : startOf(startsOn, zone);
  return { startsAt, endsAt: days === null ? null : startOf(addDays(first, days), zone) };
}

/**
 * The discounts that may apply at `now` in a store, as a database filter: started, not ended by
 * hand or by time. Whether uses are left is checked on each row.
 */
export const runningWhere = (storeId: string, now: Date) => ({ storeId, startsAt: { lte: now }, endedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] });

/** What an order keeps of the discount it used: enough to say it again and to price an edit. */
export interface DiscountCopy {
  id: string;
  kind: DiscountKind;
  code: string | null;
  name: { en: string; ar: string };
  valueKind: DiscountValueKind;
  value: number;
  target: DiscountTarget;
  productIds: string[];
}

/**
 * The discount again for an order that was edited: the copy's own rule over the new lines, with no
 * minimum, limit or time asked again. The merchant changed the order; the shopper keeps the deal.
 */
export const amountAgain = (copy: DiscountCopy, lines: readonly DiscountLine[], subtotal: number): number => amountOf({ ...copy, minimumSubtotal: null }, lines, subtotal);

/** What an order shows of the discount it used: its own copy, and what it takes off. */
export const orderDiscountOf = (order: { discount: number; discountCopy: unknown }): OrderDiscountDto | null => {
  const copy = order.discountCopy as DiscountCopy | null;
  return copy ? { kind: copy.kind, code: copy.code, name: textOf(copy.name), amount: order.discount } : null;
};

/** What of a discount is said when it is written on a picture or a video (docs/features/ai-media.md, What goes on). */
export interface OfferFacts {
  valueKind: DiscountValueKind;
  value: number;
  /** Null for one that applies by itself. */
  code: string | null;
  minimumSubtotal: number | null;
}

/**
 * A discount in one line, in a language, from its own facts and nothing else: what it takes off,
 * the smallest order it asks for, and its code. The one place an offer becomes words for a
 * picture: nobody types it, and no model writes it. `money`: how an amount is written
 * (`formatMoney` with the store's currency). `ar` is Egyptian Arabic.
 */
export function offerLine(facts: OfferFacts, language: "en" | "ar", money: (amount: number, language: "en" | "ar") => string): string {
  const off = facts.valueKind === "percent" ? new Intl.NumberFormat(`${language}-EG`, { style: "percent", maximumFractionDigits: 0 }).format(facts.value / 100) : money(facts.value, language);
  const minimum = facts.minimumSubtotal !== null && facts.minimumSubtotal > 0 ? money(facts.minimumSubtotal, language) : null;
  return language === "ar"
    ? [`خصم ${off}`, ...(minimum ? [`على الطلبات فوق ${minimum}`] : []), ...(facts.code ? [`بكود ${facts.code}`] : [])].join(" ")
    : [`${off} off`, ...(minimum ? [`on orders over ${minimum}`] : []), ...(facts.code ? [`with code ${facts.code}`] : [])].join(" ");
}
