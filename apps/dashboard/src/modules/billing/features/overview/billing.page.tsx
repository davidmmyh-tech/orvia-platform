import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import type { AddOnFeature } from "../../shared/billing.service";
import { AddOnsSection } from "./add-ons.section";
import { FinishPlanCard } from "./finish-plan.card";
import { LockedWorkspaces } from "./locked-workspaces";
import { NextPaymentCard } from "./next-payment.card";
import { NoPlanCard, PlanCard } from "./plan.card";
import { UsageList } from "./usage-list";
import { useBillingOverview } from "./use-billing-overview";

/**
 * Billing in three parts (billing/customize-a-plan.md, Billing): the plan, the next payment, and
 * what is used. Everyone in the account reads it; only the owner acts. UI only.
 */
export function BillingPage({
  accountId,
  isOwner,
  planEnded = false,
  buy = null,
  onBuyClosed,
}: {
  accountId: string;
  isOwner: boolean;
  /** With no plan: a paid plan ended (`me`'s `planEnded`); false on the free account, which never paid. */
  planEnded?: boolean;
  /** Opens that add-on's dialog (`?buy`, from "Buy more"). */
  buy?: AddOnFeature | null;
  onBuyClosed?: () => void;
}) {
  const { t } = useT();
  const { state, usage } = useBillingOverview(accountId);

  if (state.isPending) return <PageLoader label={t("billing.loading")} />;
  if (state.error) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(errorKeyOf(state.error))}
          <Button variant="outline" size="sm" onClick={() => state.refetch()}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  const { subscription, endsSoon } = state.data;
  const live = subscription != null && subscription.status !== "canceled";

  return (
    <section className="max-w-3xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold">{t("billing.title")}</h1>
        {isOwner && (
          <Button asChild variant="outline">
            <Link to="/accounts/$accountId/billing/payments" params={{ accountId }}>
              {t("billing.payments")}
            </Link>
          </Button>
        )}
      </div>
      {!isOwner && <p className="text-muted-foreground">{t("billing.readOnly")}</p>}

      <section aria-labelledby="billing-plan" className="space-y-3">
        <h2 id="billing-plan" className="font-semibold">
          {t("billing.part.plan")}
        </h2>
        {!live && isOwner && <FinishPlanCard accountId={accountId} />}
        {live ? <PlanCard accountId={accountId} subscription={subscription} isOwner={isOwner} /> : <NoPlanCard accountId={accountId} isOwner={isOwner} ended={subscription} free={!planEnded} />}
        <LockedWorkspaces accountId={accountId} isOwner={isOwner} />
      </section>

      {live && subscription.status === "active" && !subscription.cancelAtPeriodEnd && <NextPaymentCard accountId={accountId} subscription={subscription} endsSoon={endsSoon} isOwner={isOwner} />}

      <section aria-labelledby="billing-usage" className="space-y-6">
        <h2 id="billing-usage" className="font-semibold">
          {t("billing.usage.title")}
        </h2>
        {usage.isPending && <PageLoader label={t("billing.loading")} />}
        {usage.error && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              {t(errorKeyOf(usage.error))}
              <Button variant="outline" size="sm" onClick={() => usage.refetch()}>
                {t("common.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {usage.data && <UsageList usage={usage.data} accountId={accountId} isOwner={isOwner} />}
        <AddOnsSection accountId={accountId} isOwner={isOwner} buy={buy} onBuyClosed={onBuyClosed} />
      </section>
    </section>
  );
}
