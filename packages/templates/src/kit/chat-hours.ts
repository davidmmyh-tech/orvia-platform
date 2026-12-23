/**
 * A store's chat hours (docs/features/sites/messages.md): per weekday, up to two spans, in the
 * store's time zone. One reader for the API (which decides whether the chat is open), the
 * dashboard's form and the store's bubble (which says when it is back). Pure.
 */
import { z } from "zod";

/** 0 is Sunday, as `Date.getDay`. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const SPANS_PER_DAY = 2;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const span = z
  .object({ from: z.string().regex(TIME), to: z.string().regex(TIME) })
  .refine((value) => value.from < value.to, { message: "ends_before_start" });
/** One day's spans, in order and not overlapping. */
const day = z
  .array(span)
  .max(SPANS_PER_DAY)
  .refine((spans) => spans.every((item, index) => index === 0 || spans[index - 1]!.to <= item.from), { message: "overlap" });

export const chatHoursSchema = z.object({ days: z.object(Object.fromEntries(WEEKDAYS.map((d) => [String(d), day])) as Record<`${(typeof WEEKDAYS)[number]}`, typeof day>) });
export type ChatHours = z.infer<typeof chatHoursSchema>;

/** Sunday to Thursday, 10:00 to 18:00: what a store starts with. */
export const DEFAULT_CHAT_HOURS: ChatHours = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [{ from: "10:00", to: "18:00" }], "2": [{ from: "10:00", to: "18:00" }], "3": [{ from: "10:00", to: "18:00" }], "4": [{ from: "10:00", to: "18:00" }], "5": [], "6": [] } };

/** Stored hours as they are, or the defaults where they do not read. */
export function readChatHours(value: unknown): ChatHours {
  const read = chatHoursSchema.safeParse(value);
  return read.success ? read.data : DEFAULT_CHAT_HOURS;
}

/** The weekday and the time of day at `at` in `timeZone`. */
function localOf(at: Date, timeZone: string): { weekday: number; time: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday")), time: `${part("hour")}:${part("minute")}` };
}

export function withinHours(hours: ChatHours, at: Date, timeZone: string): boolean {
  const { weekday, time } = localOf(at, timeZone);
  return (hours.days[String(weekday) as keyof ChatHours["days"]] ?? []).some((item) => item.from <= time && time < item.to);
}

/**
 * When the chat opens next, from `at` (not counting a span already open): the weekday and the time
 * it starts, in the store's time zone, for the bubble to say. Null when no day has hours.
 */
export function nextOpening(hours: ChatHours, at: Date, timeZone: string): { weekday: number; from: string } | null {
  const { weekday, time } = localOf(at, timeZone);
  for (let ahead = 0; ahead < 8; ahead += 1) {
    const day = (weekday + ahead) % 7;
    const spans = hours.days[String(day) as keyof ChatHours["days"]] ?? [];
    const next = spans.find((item) => ahead > 0 || item.from > time);
    if (next) return { weekday: day, from: next.from };
  }
  return null;
}
