import { billingPeriods } from "@orvistra/content";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { type ChosenPlan, chosenPlanSearch } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import type { BillingPeriod, PublicPackages } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";

/** The package being customised, its price for the period, and the ways to another period or package. UI only. */
export function PlanHead({
  accountId,
  pkg,
  period,
  onPeriod,
  carry,
  disabled = false,
}: {
  accountId: string;
  pkg: PublicPackages["packages"][number];
  period: BillingPeriod;
  onPeriod: (period: BillingPeriod) => void;
  /** What to take along to the plans page, so choosing another package keeps what was added. */
  carry?: ChosenPlan;
  disabled?: boolean;
}) {
  const { t } = useT();
  const { money, text } = useBillingFormat();
  const price = pkg.prices.find((each) => each.period === period);
  const periods = billingPeriods.filter((each) => pkg.prices.some((cell) => cell.period === each));
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold">{text(pkg.name)}</h2>
          {price && (
            <p className="text-muted-foreground">
              {money(price.amount, price.currency)} {t(`billing.per.${period}`)}
            </p>
          )}
        </div>
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link to="/accounts/$accountId/billing/plans" params={{ accountId }} search={chosenPlanSearch(carry)}>
            {t("billing.customize.another")}
          </Link>
        </Button>
      </div>
      {periods.length > 1 && (
        <div role="group" aria-label={t("billing.plans.period")} className="flex flex-wrap gap-2">
          {periods.map((each) => (
            <Button key={each} variant={each === period ? "default" : "outline"} size="sm" aria-pressed={each === period} disabled={disabled} onClick={() => onPeriod(each)}>
              {t(`billing.period.${each}`)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
