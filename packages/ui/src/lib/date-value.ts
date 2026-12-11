/**
 * Dates in forms are plain `YYYY-MM-DD` strings (a calendar day, no time zone), and times `HH:mm`:
 * they survive JSON, drafts and Zod as they are, and match what the API takes.
 */

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** The local-midnight Date of a `YYYY-MM-DD` string, or undefined when it is not a real day. */
export function parseDateValue(value: string | undefined): Date | undefined {
  const match = value ? DATE.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : undefined;
}

/** The `YYYY-MM-DD` string of a Date's local day. */
export function toDateValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isTimeValue(value: string | undefined): value is string {
  return !!value && TIME.test(value);
}
