/**
 * The sales page's rules (docs/features/commerce/sales.md): the store's days, the period a person
 * picks and the one before it, and the kinds of page a visit can start on. Pure: no database, no
 * clock of its own.
 */

import { addDays, dayOf, daysBetween, startOf } from "@/common/time/zone-days";

/** The store's days are counted in its country's time zone, from the one list in @orvistra/templates. */
export { storeTimeZone } from "@orvistra/templates";

export { addDays, dayOf, daysBetween, startOf };

export const SALES_PERIODS = ["today", "7d", "30d", "month", "range"] as const;
export type SalesPeriod = (typeof SALES_PERIODS)[number];
/** The longest range a person can pick. */
export const SALES_RANGE_MAX_DAYS = 366;

/** A run of the store's days, first and last included, with the instants it covers. */
export interface Span {
  first: string;
  last: string;
  from: Date;
  /** The end, not included: the start of the day after `last`, or now when that is sooner. */
  to: Date;
}

/**
 * The period a person picked and the one just before it, of as many days. `range` needs `first`
 * and `last` (the store's days); a range that ends after today stops at today. Null: a range that
 * makes no sense (ends before it starts, or is longer than the most).
 */
export function periodOf(period: SalesPeriod, now: Date, zone: string, range?: { first?: string; last?: string }): { current: Span; previous: Span } | null {
  const today = dayOf(now, zone);
  let first: string;
  let last = today;
  if (period === "today") first = today;
  else if (period === "7d") first = addDays(today, -6);
  else if (period === "30d") first = addDays(today, -29);
  else if (period === "month") first = `${today.slice(0, 8)}01`;
  else {
    if (!range?.first || !range.last || !/^\d{4}-\d{2}-\d{2}$/.test(range.first) || !/^\d{4}-\d{2}-\d{2}$/.test(range.last)) return null;
    first = range.first;
    last = range.last > today ? today : range.last;
    if (last < first || daysBetween(first, last) + 1 > SALES_RANGE_MAX_DAYS) return null;
  }
  const length = daysBetween(first, last) + 1;
  const span = (a: string, b: string): Span => {
    const end = startOf(addDays(b, 1), zone);
    return { first: a, last: b, from: startOf(a, zone), to: end > now ? now : end };
  };
  return { current: span(first, last), previous: span(addDays(first, -length), addDays(first, -1)) };
}

/** Every day of a span, in order. */
export const daysOf = (span: Pick<Span, "first" | "last">): string[] => Array.from({ length: daysBetween(span.first, span.last) + 1 }, (_, index) => addDays(span.first, index));

export { VISIT_PAGES, type VisitPage } from "@orvistra/templates";

/** The share of `part` in `whole`, as a number from 0 to 1; null when there is no whole. */
export const shareOf = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);
