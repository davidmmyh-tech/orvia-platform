/** Pure helpers for showing a store's orders. No React, no API. */

/** A time as the person reads it: their language's date and time. */
export const formatWhen = (at: string, locale: string): string => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(at));

/** A day of the store (`YYYY-MM-DD`) as the person reads it, without moving it to their own time zone. */
export const formatDay = (day: string, locale: string): string => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** A count in the person's digits. */
export const formatCount = (count: number, locale: string): string => new Intl.NumberFormat(locale).format(count);

/** A share from 0 to 1 as a percentage. */
export const formatShare = (share: number, locale: string): string => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(share);
