import { countForm, CURRENCY, formatMoney, formatNumber } from "@orvistra/content";
import { useT } from "./i18n";

/** What can be added to a plan, in words: real amounts, never "blocks", and nothing for none. Here, not in billing, because sign-up and sign-in say it too. No markup. */
export function useExtraText() {
  const { t, locale } = useT();
  const price = (amount: number) => formatMoney(amount, CURRENCY, locale);
  const n = (value: number) => formatNumber(value, locale);
  const places = (feature: "workspaces" | "websites", count: number) =>
    count > 0 ? t(`billing.customize.added.${feature}.${countForm(locale, count)}`, { count: n(count) }) : null;
  const credits = (amount: number) => (amount > 0 ? t("billing.customize.added.credits", { credits: n(amount) }) : null);
  return {
    /** "+2 workspaces". */
    places,
    /** "+500 credits a month". */
    credits,
    eachPlace: (monthlyPrice: number) => t("billing.customize.each", { price: price(monthlyPrice) }),
    eachCredits: (monthlyPrice: number, size: number) => t("billing.customize.eachCredits", { price: price(monthlyPrice), credits: n(size) }),
    /** What the plan has of it with nothing added; nothing said for none. */
    covers: (feature: "workspaces" | "websites", covered: number | null) =>
      covered === 0 ? null : covered === null ? t("billing.lines.covered.unlimited") : t(`billing.lines.covered.${feature}`, { count: n(covered) }),
  };
}
