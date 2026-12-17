import { useMemo } from "react";
import { useT } from "@/lib/i18n";

/**
 * How analytics writes its numbers and days, in the page's language. The API answers a rate or a
 * share as a fraction (0.05) and a day as a UTC day: this turns them into text, and works nothing
 * else out.
 */
export function useAnalyticsFormat() {
  const { locale } = useT();
  return useMemo(() => {
    const latn = { numberingSystem: "latn" } as const;
    const short = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1, ...latn });
    const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, ...latn });
    const share = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1, ...latn });
    const moved = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero", ...latn });
    // A day the API names is a UTC day: written as that day wherever the person is.
    const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC", ...latn });
    const longDay = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC", ...latn });
    const moment = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", ...latn });
    const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", ...latn });
    const hour = new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC", ...latn });
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
    const regions = new Intl.DisplayNames(locale, { type: "region", fallback: "code" });
    const list = new Intl.ListFormat(locale, { type: "conjunction" });
    return {
      /** 12,345 as 12.3K. */
      short: (value: number) => short.format(value),
      whole: (value: number) => whole.format(value),
      /** 0.05 as 5%. */
      share: (value: number) => share.format(value),
      /** 0.25 as +25%. */
      moved: (value: number) => moved.format(value),
      day: (value: string) => day.format(new Date(`${value}T00:00:00.000Z`)),
      longDay: (value: string) => longDay.format(new Date(`${value}T00:00:00.000Z`)),
      /** An instant, in the person's own time. */
      moment: (value: string) => moment.format(new Date(value)),
      time: (value: string) => time.format(new Date(value)),
      /** An hour of the day, 0 to 23. */
      hour: (value: number) => hour.format(new Date(Date.UTC(2024, 0, 1, value))),
      /** 1 is Monday, 7 is Sunday. 2024-01-01 was a Monday. */
      weekday: (value: number) => weekday.format(new Date(Date.UTC(2024, 0, value))),
      /** A country code as the country's name; anything else as it came. */
      region: (code: string) => {
        try {
          return /^[A-Za-z]{2}$/.test(code) ? (regions.of(code.toUpperCase()) ?? code) : code;
        } catch {
          return code;
        }
      },
      list: (items: string[]) => list.format(items),
    };
  }, [locale]);
}

export type AnalyticsFormat = ReturnType<typeof useAnalyticsFormat>;
