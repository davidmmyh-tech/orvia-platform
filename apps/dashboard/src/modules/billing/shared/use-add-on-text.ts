import { formatNumber } from "@orvistra/content";
import { useT } from "@/lib/i18n";
import type { AddOnAmount } from "./billing.service";

/** What an add-on adds, in words: "2 extra workspaces", "1 credit pack (500 credits)". No markup. */
export function useAddOnText() {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  return (addOn: AddOnAmount) =>
    addOn.feature === "aiCredits"
      ? t("billing.addOns.amount.aiCredits", {
          quantity: n(addOn.quantity),
          credits: n(addOn.credits ?? 0),
        })
      : t(`billing.addOns.amount.${addOn.feature}`, { quantity: n(addOn.quantity) });
}
