import { formatNumber } from "@orvistra/content";
import { PlanDeal } from "@orvistra/ui/app/plan-customizer";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import { MB } from "@/lib/limits";
import type { BetterDeal, BillingPeriod } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";

type Props = {
  /** The API found it and worked out both numbers; null: there is none, and nothing shows. */
  deal: BetterDeal | null | undefined;
  currency: string;
  period: BillingPeriod;
  onTake: (deal: BetterDeal) => void;
};

/** "Growth gives you at least the same for less": what is more, how much less, and taking it. UI only. */
export function Deal({ deal, currency, period, onTake }: Props) {
  const { t, locale } = useT();
  const { money, text } = useBillingFormat();
  if (!deal) return null;
  const gain = ({ feature, has, gives }: BetterDeal["more"][number]): string => {
    if (feature === "marketing" || feature === "ownDomain") return t(`billing.plans.fact.${feature}`);
    const say = (value: number | null) =>
      value === null ? t("billing.limits.unlimited") : feature === "storageMb" ? formatFileSize(value * MB, locale) : formatNumber(value, locale);
    return t("billing.deal.gain", { name: t(`billing.deal.${feature}`), gives: say(gives), has: say(has) });
  };
  return (
    <PlanDeal
      title={t("billing.deal.title", { package: text(deal.name), saving: money(deal.saving, currency) })}
      gains={[
        { id: "price", text: t("billing.deal.price", { price: money(deal.amount, currency), period: t(`billing.period.${period}`) }) },
        ...deal.more.map((each) => ({ id: each.feature, text: gain(each) })),
      ]}
      action={
        <Button variant="outline" size="sm" onClick={() => onTake(deal)}>
          {t("billing.deal.take", { package: text(deal.name) })}
        </Button>
      }
    />
  );
}
