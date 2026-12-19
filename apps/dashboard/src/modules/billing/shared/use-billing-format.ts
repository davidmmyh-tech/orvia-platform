import { formatMoney } from "@orvistra/content";
import { useT } from "@/lib/i18n";

/** Money and dates in the reader's language. No markup. */
export function useBillingFormat() {
  const { locale } = useT();
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "long", numberingSystem: "latn" });
  return {
    money: (amount: number, currency: string) => formatMoney(amount, currency, locale),
    date: (iso: string) => dates.format(new Date(iso)),
    /** A package or other text kept in both languages. */
    text: (value: { en: string; ar: string }) => value[locale],
  };
}
