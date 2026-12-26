import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { BillLines } from "../../shared/bill-lines";
import { linesQuery } from "../../shared/billing-queries";
import type { Subscription } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { useBillingOverview } from "./use-billing-overview";

/**
 * The next payment of a live plan: when, how much and for what, who will be locked, and paying it.
 * Calm until the last days (`endsSoon`, the API's answer): only then does it warn. UI only.
 */
export function NextPaymentCard({ accountId, subscription, endsSoon, isOwner }: { accountId: string; subscription: Subscription; endsSoon: boolean; isOwner: boolean }) {
  const { t, locale } = useT();
  const { money, date } = useBillingFormat();
  const lines = useQuery(linesQuery(accountId));
  const { payNext } = useBillingOverview(accountId);
  const { currentPeriod, nextPeriod } = subscription;
  if (!currentPeriod) return null;
  const on = date(currentPeriod.endsAt);
  const renewal = lines.data?.renewal;
  const locks = renewal?.workspaces.filter((workspace) => !workspace.stays) ?? [];

  return (
    <section aria-labelledby="billing-next" className="space-y-3">
      <h2 id="billing-next" className="font-semibold">
        {t("billing.part.next")}
      </h2>
      <Card>
        <CardContent className="space-y-5">
          <h3 className="text-xl font-semibold">{t(nextPeriod === "paid" ? "billing.next.paid" : "billing.nextPayment.by", { date: on })}</h3>
          {nextPeriod === "pending" && <p>{t("billing.next.pending")}</p>}
          {nextPeriod !== null && <p className="text-muted-foreground">{t("billing.next.locked")}</p>}
          {endsSoon && (
            <Alert variant="warning">
              <AlertDescription>{t("billing.next.due", { date: on })}</AlertDescription>
            </Alert>
          )}
          {lines.isPending && <Loader label={t("billing.lines.loading")} className="min-h-24 justify-center" />}
          {lines.error && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {t(errorKeyOf(lines.error))}
                <Button variant="outline" size="sm" onClick={() => lines.refetch()}>
                  {t("common.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {lines.data && !renewal && <p>{t("billing.nextPayment.none")}</p>}
          {renewal && (
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-3">
                <dt>{t("billing.lines.renewal.plan")}</dt>
                <dd className="shrink-0 tabular-nums">{money(renewal.planAmount, renewal.currency)}</dd>
              </div>
              <BillLines lines={renewal.lines} currency={renewal.currency} />
              <div className="flex justify-between gap-3 border-t pt-2 text-lg font-semibold">
                <dt>{t("billing.lines.renewal.total")}</dt>
                <dd className="shrink-0 tabular-nums">{money(renewal.total, renewal.currency)}</dd>
              </div>
            </dl>
          )}
          {locks.length > 0 && <p className="text-sm">{t("billing.nextPayment.locks", { date: on, names: new Intl.ListFormat(locale).format(locks.map((workspace) => workspace.name)) })}</p>}
          {!endsSoon && nextPeriod === null && <p className="text-[13px] text-muted-foreground">{t("billing.nextPayment.calm")}</p>}
          {payNext.error != null && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{t(errorKeyOf(payNext.error))}</AlertDescription>
            </Alert>
          )}
          {isOwner && nextPeriod !== "paid" && (
            <Button variant={endsSoon || nextPeriod === "pending" ? "default" : "outline"} loading={payNext.isPending} onClick={() => payNext.mutate()}>
              {t(nextPeriod === "pending" ? "billing.next.continue" : "billing.next.pay")}
            </Button>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
