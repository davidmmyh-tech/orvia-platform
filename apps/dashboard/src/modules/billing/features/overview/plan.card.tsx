import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import type { Subscription } from "../../shared/billing.service";
import { SubscriptionStatusBadge } from "../../shared/status-badge";
import { TestBadge } from "../../shared/test-badge";
import { useBillingFormat } from "../../shared/use-billing-format";
import { CancelPaymentDialog } from "./cancel-payment.dialog";
import { CancelPlanDialog } from "./cancel-plan.dialog";
import { useBillingOverview } from "./use-billing-overview";

/**
 * No plan: the free account (`free`, it never paid: everything works, going live needs a plan) or
 * a paid plan that ended. Either says why the last subscription ended, if one did (a first payment
 * not completed leaves the account free).
 */
export function NoPlanCard({ accountId, isOwner, ended, free }: { accountId: string; isOwner: boolean; ended: Subscription | null; free: boolean }) {
  const { t } = useT();
  const { date } = useBillingFormat();
  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="text-xl font-semibold">{t(free ? "billing.free.title" : "billing.none.title")}</h3>
        {free && <p>{t("billing.free.body")}</p>}
        {ended?.endReason && (
          <p className="text-muted-foreground">
            {ended.canceledAt && `${t("billing.ended", { date: date(ended.canceledAt) })}. `}
            {t(`billing.endReason.${ended.endReason}`)}
          </p>
        )}
        <p>{isOwner ? t(free ? "billing.free.owner" : "billing.none.owner") : t("billing.none.other")}</p>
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

/** The live plan: what it is, what it costs, and changing, customising or ending it. The next payment has its own card. */
export function PlanCard({ accountId, subscription, isOwner }: { accountId: string; subscription: Subscription; isOwner: boolean }) {
  const { t } = useT();
  const { money, date, text } = useBillingFormat();
  const { cancel, cancelPayment, resume, undoChange, nameOf } = useBillingOverview(accountId);
  const period = subscription.currentPeriod;
  const name = period ? text(period.name) : subscription.package.key;
  const change = subscription.scheduledChange;
  const pending = subscription.status === "pending_payment";
  const error = resume.error ?? undoChange.error;
  // Its next period paid, or the payment waiting: the terms are fixed until it starts.
  const fixed = subscription.nextPeriod !== null;

  return (
    <Card>
      <CardContent className="space-y-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-xl font-semibold">{name}</h3>
            <SubscriptionStatusBadge status={subscription.status} />
            <TestBadge simulated={subscription.simulated} />
          </div>
          {period?.given && <p className="text-lg">{t("billing.given.price")}</p>}
          {period && !period.given && (
            <p className="text-lg">
              {money(period.amount, period.currency)} <span className="text-muted-foreground">{t(`billing.per.${period.period}`)}</span>
            </p>
          )}
        </div>
        {pending && <p>{t("billing.pending")}</p>}
        {isOwner && pending && (
          <div className="flex flex-wrap gap-3">
            {subscription.checkoutUrl && (
              <Button asChild>
                <a href={subscription.checkoutUrl}>{t("billing.next.continue")}</a>
              </Button>
            )}
            <CancelPaymentDialog cancelPayment={cancelPayment} />
          </div>
        )}
        {period && !pending && <p className="font-semibold">{t(subscription.cancelAtPeriodEnd ? "billing.ends" : period.given ? "billing.given.until" : "billing.paidUntil", { date: date(period.endsAt) })}</p>}
        {change && period && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <p>
              {t("billing.scheduled", {
                date: date(period.endsAt),
                package: nameOf(change.package.id) ? text(nameOf(change.package.id)!) : change.package.key,
                period: t(`billing.period.${change.period}`),
              })}
            </p>
            {isOwner && !fixed && (
              <Button variant="outline" size="sm" loading={undoChange.isPending} onClick={() => undoChange.mutate()}>
                {t("billing.scheduled.undo")}
              </Button>
            )}
          </div>
        )}
        {subscription.simulated && <p className="text-[13px] text-muted-foreground">{t("billing.test.note")}</p>}
        {error != null && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
          </Alert>
        )}
        {isOwner && !pending && (subscription.cancelAtPeriodEnd || !fixed) && (
          <div className="flex flex-wrap gap-3">
            {subscription.cancelAtPeriodEnd ? (
              <Button loading={resume.isPending} onClick={() => resume.mutate()}>
                {t("billing.resume")}
              </Button>
            ) : (
              <>
                {subscription.status === "active" && (
                  <Button asChild>
                    <Link to="/accounts/$accountId/billing/customize" params={{ accountId }}>
                      {t("billing.customize.title")}
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
                    {t("billing.change")}
                  </Link>
                </Button>
                {period && <CancelPlanDialog packageName={name} endsOn={date(period.endsAt)} cancel={cancel} />}
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
