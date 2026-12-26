import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { queryClient } from "@/lib/api";
import { chosenPlanSearch } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { chosenPlanQuery } from "../../shared/billing-queries";
import { clearChosenPlan } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";

/** The plan the owner chose and has not paid for, and putting it away. No markup. */
function useFinishPlan(accountId: string) {
  const { queryKey } = chosenPlanQuery(accountId);
  const chosen = useQuery(chosenPlanQuery(accountId));
  const dismiss = useMutation({
    mutationFn: () => clearChosenPlan(accountId),
    onSuccess: () => queryClient.setQueryData(queryKey, null),
  });
  return { chosen: chosen.data ?? null, dismiss };
}

/**
 * "Finish your plan" (billing/customize-a-plan.md): what the owner chose and left before paying, at
 * today's price. Nothing when there is none, or it cannot be bought now; it is only a reminder, so
 * a read that fails shows nothing either. UI only.
 */
export function FinishPlanCard({ accountId }: { accountId: string }) {
  const { t } = useT();
  const { money, text } = useBillingFormat();
  const { chosen, dismiss } = useFinishPlan(accountId);
  if (!chosen) return null;
  return (
    <Card className="border-primary">
      <CardContent className="space-y-3">
        <h3 className="text-xl font-semibold">{t("billing.finish.title")}</h3>
        <p>
          {t("billing.finish.body", { package: text(chosen.name), period: t(`billing.period.${chosen.period}`), total: money(chosen.total, chosen.currency) })}
        </p>
        {dismiss.error != null && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{t(errorKeyOf(dismiss.error))}</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/accounts/$accountId/billing/customize" params={{ accountId }} search={chosenPlanSearch(chosen)}>
              {t("billing.finish.continue")}
            </Link>
          </Button>
          <Button variant="ghost" loading={dismiss.isPending} onClick={() => dismiss.mutate()}>
            {t("billing.finish.dismiss")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
