const DATE = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)(?:([\s,،]+(?:at\s+|الساعة\s+)?)([01]\d|2[0-3]):([0-5]\d)(?!\d))?/g;

/**
 * A task's words as a person reads them: the exact dates the team writes ("2027-01-14 at 18:30",
 * which the Social manager needs that way) said as a day ("Thursday, January 14 at 6:30 PM"), in
 * the language of the words themselves. Only for showing: a field that edits the words keeps them
 * as they are.
 */
export function saidDates(words: string): string {
  const locale = /[\u0600-\u06FF]/.test(words) ? "ar" : "en";
  return words.replace(DATE, (written: string, year: string, month: string, day: string, between?: string, hour?: string, minute?: string) => {
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0)));
    // Not a day there is (2027-02-31): it stays as it was written.
    if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return written;
    const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC", numberingSystem: "latn" }).format(date);
    const said = say({ weekday: "long", day: "numeric", month: "long" });
    return hour === undefined ? said : `${said}${between!}${say({ hour: "numeric", minute: "2-digit" })}`;
  });
}
