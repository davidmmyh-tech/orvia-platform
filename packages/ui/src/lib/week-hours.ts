/**
 * Hours per weekday, as a store's chat and Orvistra's support keep them (sites/messages.md,
 * support-chat.md): up to two spans a day, `HH:mm`, the API's `chatHoursSchema` being the rule this
 * mirrors so a person sees a problem before sending. Pure.
 */
export type Span = { from: string; to: string };
export type DayKey = "0" | "1" | "2" | "3" | "4" | "5" | "6";
export type WeekDays = Record<DayKey, Span[]>;
export type DayProblem = "ends_before_start" | "overlap";

/** The week as Egypt counts it, from Saturday. */
export const WEEK: readonly DayKey[] = ["6", "0", "1", "2", "3", "4", "5"];

/** Spans a day may have. Mirrors the API's `SPANS_PER_DAY`. */
export const SPANS_PER_DAY = 2;

export const DEFAULT_SPAN: Span = { from: "10:00", to: "18:00" };

/** What is wrong with one day's spans, the first problem only; null when they are fine. */
export function dayProblem(spans: Span[]): DayProblem | null {
  if (spans.some((span) => span.from >= span.to)) return "ends_before_start";
  if (spans.some((span, index) => index > 0 && spans[index - 1]!.to > span.from)) return "overlap";
  return null;
}

/** The first day with a problem, or null when the whole week is fine. */
export function weekProblem(days: WeekDays): { day: DayKey; problem: DayProblem } | null {
  for (const day of WEEK) {
    const problem = dayProblem(days[day]);
    if (problem) return { day, problem };
  }
  return null;
}

/** A weekday's name in the reader's language: 2026-01-04 was a Sunday. */
export function weekdayName(day: DayKey, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + Number(day))));
}

/** A day's hours as one line ("10:00 – 18:00, 20:00 – 22:00"), or null for a day with none. */
export function spansText(spans: Span[]): string | null {
  return spans.length ? spans.map((span) => `${span.from} – ${span.to}`).join(", ") : null;
}

/** A second span after the first, an hour after it ends where the day has room. */
export function nextSpan(first: Span): Span {
  const [hours] = first.to.split(":").map(Number) as [number];
  const start = Math.min(hours + 1, 22);
  return { from: `${String(start).padStart(2, "0")}:00`, to: `${String(start + 1).padStart(2, "0")}:00` };
}
