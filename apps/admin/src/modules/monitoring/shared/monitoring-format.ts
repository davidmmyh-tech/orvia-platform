/**
 * Number formats of the monitoring pages. Pure: the locale comes in, Intl does the rest,
 * so Arabic shows its own digits and separators.
 */

// Building an Intl formatter costs far more than using one: a list of 200 lines would build 200.
// One per language and options, kept for the page's life (a few dozen at most).
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let format = numberFormats.get(key);
  if (!format) numberFormats.set(key, (format = new Intl.NumberFormat(locale, options)));
  return format;
}

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(locale, options)));
  return format;
}

export function formatNumber(value: number, locale: string, maximumFractionDigits = 1): string {
  return numberFormat(locale, { maximumFractionDigits }).format(value);
}

/** 12.5 → "12.5%". */
export function formatPercent(value: number, locale: string): string {
  return numberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(value / 100);
}

/** Milliseconds, with the unit Intl gives in that language. */
export function formatMs(value: number, locale: string): string {
  return numberFormat(locale, { style: "unit", unit: "millisecond", unitDisplay: "short", maximumFractionDigits: 0 }).format(value);
}

/** Megabytes, shown as GB from 1024 MB. */
export function formatMemory(mb: number, locale: string): string {
  if (mb >= 1024) {
    return numberFormat(locale, { style: "unit", unit: "gigabyte", unitDisplay: "short", maximumFractionDigits: 1 }).format(mb / 1024);
  }
  return numberFormat(locale, { style: "unit", unit: "megabyte", unitDisplay: "short", maximumFractionDigits: 0 }).format(mb);
}

/** Rule durations: 120 → "2 min", 45 → "45 sec". */
export function formatSeconds(seconds: number, locale: string): string {
  const [value, unit] = seconds >= 60 && seconds % 60 === 0 ? [seconds / 60, "minute"] : [seconds, "second"];
  return numberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(value);
}

/** Uptime: the two largest parts, as "3 d 4 h" or "5 min 12 sec". */
export function formatUptime(totalSeconds: number, locale: string): string {
  const parts: [number, string][] = [
    [Math.floor(totalSeconds / 86_400), "day"],
    [Math.floor((totalSeconds % 86_400) / 3_600), "hour"],
    [Math.floor((totalSeconds % 3_600) / 60), "minute"],
    [Math.floor(totalSeconds % 60), "second"],
  ];
  const first = parts.findIndex(([value]) => value > 0);
  const shown = first === -1 ? [parts[3]!] : parts.slice(first, first + 2).filter(([value], index) => index === 0 || value > 0);
  return shown.map(([value, unit]) => numberFormat(locale, { style: "unit", unit, unitDisplay: "narrow" }).format(value)).join(" ");
}

export function formatTime(iso: string, locale: string, withSeconds = true): string {
  return dateFormat(locale, { hour: "2-digit", minute: "2-digit", second: withSeconds ? "2-digit" : undefined }).format(new Date(iso));
}

/** Log lines can span days: "Dec 11, 09:00:05". */
export function formatDateTime(iso: string, locale: string): string {
  return dateFormat(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));
}
