import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { StepsBar } from "@orvistra/ui/app/steps-bar";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { AskOwner } from "@/lib/plan-banner";
import { packagesQuery, subscriptionQuery } from "../../shared/billing-queries";
import { useBillingFormat } from "../../shared/use-billing-format";
import { Change } from "./change";
import { Purchase } from "./purchase";
import type { Done } from "./use-change";

type Props = {
  accountId: string;
  isOwner: boolean;
  /** The package, period and extras in the address, if any. */
  chosen?: ChosenPlan;
  /** The last step of a plan chosen on the landing: look and pay. */
  review: boolean;
  onChange: (chosen: ChosenPlan) => void;
  onEdit: () => void;
  /** Everything went through. For a live plan, what did. */
  onDone: (done?: Done) => void;
};

/**
 * "Customize your plan" (billing/customize-a-plan.md): the one page where a plan is put together
 * and paid for, whether it is the first (Purchase) or a live one (Change). Says why when neither
 * is possible now. UI only.
 */
export function CustomizePage({ accountId, isOwner, chosen, review, onChange, onEdit, onDone }: Props) {
  const { t } = useT();
  const { date, text } = useBillingFormat();
  const state = useQuery(subscriptionQuery(accountId));
  const packages = useQuery(packagesQuery);
  const failed = state.error ?? packages.error;
  if (failed)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(errorKeyOf(failed))}
          <Button variant="outline" size="sm" onClick={() => void Promise.all([state.refetch(), packages.refetch()])}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  if (!state.data || !packages.data) return <PageLoader label={t("billing.loading")} />;

  const { subscription, subscriptionsOpen, paymentsOpen, simulated } = state.data;
  const live = subscription && subscription.status !== "canceled" ? subscription : null;
  const all = packages.data.packages;
  const pkg = chosen && all.find((each) => each.key === chosen.packageKey && each.prices.some((price) => price.period === chosen.period));

  const toPlans = (
    <Button asChild variant="outline" size="sm">
      <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
        {t("billing.choose")}
      </Link>
    </Button>
  );
  const toBilling = (
    <Button asChild variant="outline" size="sm">
      <Link to="/accounts/$accountId/billing" params={{ accountId }}>
        {t("billing.plans.back")}
      </Link>
    </Button>
  );

  const body = (): ReactNode => {
    if (!isOwner) return <Notice text={t("billing.customize.ownerPays")}>{live ? toBilling : <AskOwner accountId={accountId} />}</Notice>;
    if (live) {
      if (live.status === "pending_payment")
        return (
          <Notice text={t("billing.plans.pending")}>
            {live.checkoutUrl && (
              <Button asChild size="sm">
                <a href={live.checkoutUrl}>{t("billing.next.continue")}</a>
              </Button>
            )}
            {toBilling}
          </Notice>
        );
      if (live.status !== "active" || !live.currentPeriod) return <Notice text={t("billing.lines.unavailable.past_due")}>{toBilling}</Notice>;
      if (live.cancelAtPeriodEnd) return <Notice text={t("billing.plans.ending")}>{toBilling}</Notice>;
      if (live.nextPeriod) return <Notice text={t(`billing.customize.fixed.${live.nextPeriod}`, { date: date(live.currentPeriod.endsAt) })}>{toBilling}</Notice>;
      return <Change accountId={accountId} subscription={live} packages={all} chosen={chosen} simulated={simulated} onDone={onDone} />;
    }
    if (!subscriptionsOpen) return <Notice text={t("billing.plans.closed")}>{toBilling}</Notice>;
    if (!paymentsOpen) return <Notice text={t("billing.plans.unavailable")}>{toBilling}</Notice>;
    if (!chosen) return <Notice text={t("billing.customize.chooseFirst")}>{toPlans}</Notice>;
    if (!pkg) return <Notice text={t("billing.customize.gone")}>{toPlans}</Notice>;
    return (
      <Purchase
        // Another package is another purchase, from the start.
        key={pkg.id}
        accountId={accountId}
        pkg={pkg}
        chosen={chosen}
        review={review}
        simulated={simulated}
        vatNote={packages.data.vatNote ? text(packages.data.vatNote) : null}
        onChange={onChange}
        onEdit={onEdit}
        onPaid={() => onDone()}
      />
    );
  };
  const paying = review && isOwner && !live && pkg !== undefined && subscriptionsOpen && paymentsOpen;

  return (
    <section className="space-y-6">
      {paying && <StepsBar className="max-w-md" label={t("billing.steps.label")} steps={[t("billing.steps.plan"), t("billing.steps.account"), t("billing.steps.pay")]} current={2} done={t("billing.steps.done")} />}
      <div className="space-y-1">
        <Link to="/accounts/$accountId/billing" params={{ accountId }} className="text-[13px] font-semibold underline-offset-4 hover:underline">
          {t("billing.plans.back")}
        </Link>
        <h1 className="font-display text-3xl font-semibold">{t(paying ? "billing.customize.pay" : "billing.customize.title")}</h1>
        <p className="text-muted-foreground">{t(paying ? "billing.customize.payIntro" : live ? "billing.customize.changeIntro" : "billing.customize.intro")}</p>
      </div>
      {body()}
    </section>
  );
}

/** Why nothing can be customised now, with the way on. */
function Notice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        {text}
        <span className="flex flex-wrap gap-2">{children}</span>
      </AlertDescription>
    </Alert>
  );
}
