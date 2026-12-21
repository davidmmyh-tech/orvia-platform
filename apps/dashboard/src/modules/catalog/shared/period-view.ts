/** How a number moved against the period before, for the sales and revenue pages. Pure. */
export type Change = { kind: "up" | "down"; share: number } | { kind: "same" } | { kind: "new" } | null;

/** Null when there is nothing to compare: no number now or before. */
export function changeOf(now: number | null, before: number | null): Change {
  if (now === null || before === null) return null;
  if (now === before) return now === 0 ? null : { kind: "same" };
  if (before === 0) return { kind: "new" };
  return { kind: now > before ? "up" : "down", share: Math.abs(now - before) / before };
}

/** The range a person picks: a start and an end, no more than a year apart (SALES_RANGE_MAX_DAYS in the API's sales-rules.ts, which checks again), the end not before the start. */
export const RANGE_MAX_DAYS = 366;
export function rangeOk(first: string, last: string): boolean {
  if (!first || !last || last < first) return false;
  return (Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000 + 1 <= RANGE_MAX_DAYS;
}
