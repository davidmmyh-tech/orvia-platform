/**
 * Days and hours on a clock that is not the server's: the arithmetic between an instant and the
 * day and time a time zone shows, its clock changes included. A zone is a name ("Africa/Cairo",
 * `storeTimeZone`) or a fixed offset ("+04:00", `zoneBehind`); a day is `YYYY-MM-DD`. Pure: no
 * clock of its own.
 */

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Minutes the zone is ahead of UTC at `at`. */
export function offsetMinutes(at: Date, zone: string): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((part) => [part.type, part.value]));
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / MINUTE_MS);
}

/** A clock this many minutes behind UTC, as a zone: what a browser's `getTimezoneOffset` gives (-120 is "+02:00"). */
export function zoneBehind(utcOffsetMinutes: number): string {
  const ahead = Math.abs(utcOffsetMinutes);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${utcOffsetMinutes > 0 ? "-" : "+"}${two(Math.floor(ahead / 60))}:${two(ahead % 60)}`;
}

/** The day `at` falls in, in the zone. */
export const dayOf = (at: Date, zone: string): string => new Date(at.getTime() + offsetMinutes(at, zone) * MINUTE_MS).toISOString().slice(0, 10);

/** The instant the zone's clock shows `time` (`HH:mm`) on `day`. */
export function instantAt(day: string, time: string, zone: string): Date {
  const guess = Date.parse(`${day}T${time}:00Z`);
  const first = guess - offsetMinutes(new Date(guess), zone) * MINUTE_MS;
  // Across a clock change the offset at the instant itself differs from the guess's: once more settles it.
  return new Date(guess - offsetMinutes(new Date(first), zone) * MINUTE_MS);
}

/** The instant a day of the zone starts. */
export const startOf = (day: string, zone: string): Date => instantAt(day, "00:00", zone);

export const addDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
