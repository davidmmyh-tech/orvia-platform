/**
 * The sales page's rules (docs/features/commerce/sales.md): the store's days, the period a person
 * picks and the one before it, and the kinds of page a visit can start on. Pure: no database, no
 * clock of its own.
 */

/** The time zone a store's days are counted in: its country's. UTC where the country has none listed. */
const ZONES: Record<string, string> = {
  EG: "Africa/Cairo", SA: "Asia/Riyadh", AE: "Asia/Dubai", KW: "Asia/Kuwait", QA: "Asia/Qatar", BH: "Asia/Bahrain", OM: "Asia/Muscat", JO: "Asia/Amman", LB: "Asia/Beirut",
  IQ: "Asia/Baghdad", MA: "Africa/Casablanca", TN: "Africa/Tunis", DZ: "Africa/Algiers", LY: "Africa/Tripoli", SD: "Africa/Khartoum", GB: "Europe/London", DE: "Europe/Berlin", FR: "Europe/Paris", TR: "Europe/Istanbul",
};
export const storeTimeZone = (country: string | null): string => (country ? (ZONES[country] ?? "UTC") : "UTC");

/** Minutes the zone is ahead of UTC at `at`. */
function offsetMinutes(at: Date, zone: string): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((part) => [part.type, part.value]));
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

/** The store's day `at` falls in, as `YYYY-MM-DD`. */
export const dayOf = (at: Date, zone: string): string => new Date(at.getTime() + offsetMinutes(at, zone) * 60000).toISOString().slice(0, 10);

/** The instant a store's day starts. */
export function startOf(day: string, zone: string): Date {
  const guess = Date.parse(`${day}T00:00:00Z`);
  const first = guess - offsetMinutes(new Date(guess), zone) * 60000;
  // Across a clock change the offset at the start differs from the guess's: once more settles it.
  return new Date(guess - offsetMinutes(new Date(first), zone) * 60000);
}

export const addDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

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
