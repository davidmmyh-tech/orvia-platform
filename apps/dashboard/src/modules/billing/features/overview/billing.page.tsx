import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { AddOnFeature, Subscription } from "../../shared/billing.service";
import { SubscriptionStatusBadge } from "../../shared/status-badge";
import { TestBadge } from "../../shared/test-badge";
import { useBillingFormat } from "../../shared/use-billing-format";
import { AddOnsSection } from "./add-ons.section";
import { CancelPaymentDialog } from "./cancel-payment.dialog";
import { CancelPlanDialog } from "./cancel-plan.dialog";
import { UsageList } from "./usage-list";
import { useBillingOverview } from "./use-billing-overview";

/** The account's plan: package, period, renewal and state. Everyone in the account reads it; only the owner acts. UI only. */
export function BillingPage({
  accountId,
  isOwner,
  buy = null,
  onBuyClosed,
  lines = null,
}: {
  accountId: string;
  isOwner: boolean;
  /** The account's renewing lines (the lines feature), placed under the usage. */
  lines?: ReactNode;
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
        <AlertDescription>{t(errorKeyOf(state.error))}</AlertDescription>
      </Alert>
    );
  }
  const subscription = state.data.subscription;
  const live = subscription != null && subscription.status !== "canceled";

  return (
    <section className="max-w-3xl space-y-6">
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
      {live ? (
        <PlanCard accountId={accountId} subscription={subscription} isOwner={isOwner} />
      ) : usage.data?.plan === "trial" && usage.data.trialEndsAt ? (
        <TrialCard accountId={accountId} isOwner={isOwner} endsAt={usage.data.trialEndsAt} />
      ) : (
        <NoPlan accountId={accountId} isOwner={isOwner} ended={subscription} />
      )}
      {usage.data && <UsageList usage={usage.data} />}
      {lines}
      <AddOnsSection accountId={accountId} isOwner={isOwner} buy={buy} onBuyClosed={onBuyClosed} />
    </section>
  );
}

function TrialCard({
  accountId,
  isOwner,
  endsAt,
}: {
  accountId: string;
  isOwner: boolean;
  endsAt: string;
}) {
  const { t } = useT();
  const { date } = useBillingFormat();
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <h2 className="text-xl font-semibold">{t("billing.trial.title")}</h2>
        <p className="font-semibold">{t("billing.trial.ends", { date: date(endsAt) })}</p>
        <p>{isOwner ? t("billing.trial.owner") : t("billing.trial.other")}</p>
        {isOwner && (
          <Button asChild>
            <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
              {t("billing.choose")}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function NoPlan({
  accountId,
  isOwner,
  ended,
}: {
  accountId: string;
  isOwner: boolean;
  ended: Subscription | null;
}) {
  const { t } = useT();
  const { date } = useBillingFormat();
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <h2 className="text-xl font-semibold">{t("billing.none.title")}</h2>
        {ended?.endReason && (
          <p className="text-muted-foreground">
            {ended.canceledAt && `${t("billing.ended", { date: date(ended.canceledAt) })} `}
            {t(`billing.endReason.${ended.endReason}`)}
          </p>
        )}
        <p>{isOwner ? t("billing.none.owner") : t("billing.none.other")}</p>
        {isOwner && (
          <Button asChild>
            <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
              {t("billing.choose")}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function PlanCard({
  accountId,
  subscription,
  isOwner,
}: {
  accountId: string;
  subscription: Subscription;
  isOwner: boolean;
}) {
  const { t } = useT();
  const { money, date, text } = useBillingFormat();
  const { payNext, cancel, cancelPayment, resume, undoChange, nameOf } = useBillingOverview(accountId);
  const period = subscription.currentPeriod;
  const name = period ? text(period.name) : subscription.package.key;
  const change = subscription.scheduledChange;
  const error = payNext.error ?? resume.error ?? undoChange.error;
  // Paid ahead, the next period's terms are fixed until it starts: no change, no cancelling.
  const paidAhead = subscription.nextPeriod === "paid";

  return (
    <Card>
      <CardContent className="space-y-6 pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">{name}</h2>
          <SubscriptionStatusBadge status={subscription.status} />
          <TestBadge simulated={subscription.simulated} />
        </div>
        {period && (
          <p className="text-lg">
            {money(period.amount, period.currency)}{" "}
            <span className="text-muted-foreground">{t(`billing.per.${period.period}`)}</span>
          </p>
        )}
        {subscription.status === "pending_payment" && <p>{t("billing.pending")}</p>}
        {isOwner && subscription.status === "pending_payment" && (
          <div className="flex flex-wrap gap-3">
            {subscription.checkoutUrl && (
              <Button asChild>
                <a href={subscription.checkoutUrl}>{t("billing.next.continue")}</a>
              </Button>
            )}
            <CancelPaymentDialog cancelPayment={cancelPayment} />
          </div>
        )}
        {period && subscription.status !== "pending_payment" && (
          <p className="font-semibold">
            {subscription.cancelAtPeriodEnd
              ? t("billing.ends", { date: date(period.endsAt) })
              : paidAhead
                ? t("billing.next.paid", { date: date(period.endsAt) })
                : t("billing.paidUntil", { date: date(period.endsAt) })}
          </p>
        )}
        {subscription.nextPeriod === "pending" && <p>{t("billing.next.pending")}</p>}
        {period && subscription.status === "active" && !subscription.cancelAtPeriodEnd && !subscription.nextPeriod && (
          <Alert variant="warning">
            <AlertDescription>{t("billing.next.due", { date: date(period.endsAt) })}</AlertDescription>
          </Alert>
        )}
        {paidAhead && <p className="text-muted-foreground">{t("billing.next.locked")}</p>}
        {change && period && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <p>
              {t("billing.scheduled", {
                date: date(period.endsAt),
                package: nameOf(change.package.id)
                  ? text(nameOf(change.package.id)!)
                  : change.package.key,
                period: t(`billing.period.${change.period}`),
              })}
            </p>
            {isOwner && (
              <Button
                variant="outline"
                size="sm"
                loading={undoChange.isPending}
                onClick={() => undoChange.mutate()}
              >
                {t("billing.scheduled.undo")}
              </Button>
            )}
          </div>
        )}
        {subscription.simulated && (
          <p className="text-[13px] text-muted-foreground">{t("billing.test.note")}</p>
        )}
        {error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
          </Alert>
        )}
        {isOwner && subscription.status !== "pending_payment" && (
          <div className="flex flex-wrap gap-3">
            {subscription.cancelAtPeriodEnd ? (
              <Button loading={resume.isPending} onClick={() => resume.mutate()}>
                {t("billing.resume")}
              </Button>
            ) : paidAhead ? null : (
              <>
                {subscription.status === "active" && (
                  <Button loading={payNext.isPending} onClick={() => payNext.mutate()}>
                    {t(subscription.nextPeriod === "pending" ? "billing.next.continue" : "billing.next.pay")}
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
                    {t("billing.change")}
                  </Link>
                </Button>
                {period && (
                  <CancelPlanDialog
                    packageName={name}
                    endsOn={date(period.endsAt)}
                    cancel={cancel}
                  />
                )}
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
