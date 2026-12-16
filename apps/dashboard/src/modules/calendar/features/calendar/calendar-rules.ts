/**
 * The calendar's own arithmetic (posts-and-calendar.md, The calendar): the weeks a month's page
 * shows, the days it asks the API for, and turning a post's instant into the day and time of the
 * person's own clock and back. Pure, so each rule is tested alone.
 */

/** A month of a year; `month` from 0. */
export interface Month {
  year: number;
  month: number;
}

/** The day a week starts on, by language (0 Sunday … 6 Saturday): Saturday in Arabic, Monday otherwise. */
export const weekStartOf = (locale: string): number => (locale.startsWith("ar") ? 6 : 1);

export const monthOf = (date: Date): Month => ({ year: date.getFullYear(), month: date.getMonth() });
export const shiftMonth = ({ year, month }: Month, by: number): Month => monthOf(new Date(year, month + by, 1));

const pad = (value: number) => String(value).padStart(2, "0");
/** A day of the person's own clock as `YYYY-MM-DD`. */
export const dayKey = (date: Date): string => `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The whole weeks a month's page shows: its days, with the days of the months beside it that fill the first and last week. */
export function weeksOf({ year, month }: Month, weekStart: number): Date[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const weeks: Date[][] = [];
  for (let week = 0; week * 7 < lead + days; week += 1) {
    weeks.push(Array.from({ length: 7 }, (_, day) => new Date(year, month, 1 - lead + week * 7 + day)));
  }
  return weeks;
}

/** The instants a month's page covers: from its first shown day to the day after its last. */
export function rangeOf(month: Month, weekStart: number): { from: string; to: string } {
  const weeks = weeksOf(month, weekStart);
  const first = weeks[0]![0]!;
  const last = weeks.at(-1)![6]!;
  return { from: first.toISOString(), to: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).toISOString() };
}

/** A saved instant as the day and time of the person's own clock. */
export function partsOf(instant: string): { day: string; time: string } {
  const date = new Date(instant);
  return { day: dayKey(date), time: `${pad(date.getHours())}:${pad(date.getMinutes())}` };
}

/** The time a post gets when a day is chosen and no time is. */
export const DEFAULT_TIME = "09:00";

/**
 * Where a post lands when it is dragged to another day (posts-and-calendar.md, The calendar): the
 * same time of day there. Null when it cannot go there: its own day, a day before today, or today
 * once that time has passed.
 */
export function movedTo(instant: string, day: string, now: Date): string | null {
  const from = partsOf(instant);
  if (from.day === day) return null;
  const moved = instantOf(day, from.time);
  return new Date(moved).getTime() > now.getTime() ? moved : null;
}

/** A day and time of the person's own clock as an instant. */
export function instantOf(day: string, time: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const [hours, minutes] = (time || DEFAULT_TIME).split(":").map(Number) as [number, number];
  return new Date(year, month - 1, date, hours, minutes).toISOString();
}
