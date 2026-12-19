import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { useQuery } from "@tanstack/react-query";
import { billingOverviewQuery } from "../../shared/billing-queries";
import { money, when } from "../../shared/billing-labels";

/** The numbers to watch: subscriptions by state, stuck payments, open refunds, revenue per currency, and the jobs' last runs. */
export function BillingOverviewTiles() {
  const overview = useQuery(billingOverviewQuery);
  if (overview.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(overview.error)}</AlertDescription>
      </Alert>
    );
  }
  const o = overview.data;
  if (!o) return <div aria-busy className="h-28" />;
  return (
    <div className="space-y-3">
      {o.stuckPayments > 0 && (
        <Alert variant="warning">
          <AlertDescription>{`${o.stuckPayments} payment(s) pending for over 30 minutes. Reconciliation checks them every 10 minutes; they fail after 24 hours.`}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active subscriptions" value={String(o.active)} />
        <StatCard label="Past due" value={String(o.pastDue)} hint="Retrying the renewal" />
        <StatCard label="Waiting for first payment" value={String(o.pendingPayment)} />
        <StatCard label="Refund requests waiting" value={String(o.openRefundRequests)} />
        {o.revenue.map((r) => (
          <StatCard
            key={r.currency}
            label={`Revenue, last ${o.days.length} days (${r.currency})`}
            value={money(
              r.values.reduce((sum, v) => sum + v, 0),
              r.currency,
            )}
            hint={r.simulated ? "Includes test payments" : undefined}
          />
        ))}
        <StatCard label="Renewals job" value={when(o.renewalsLastRunAt)} hint="Runs daily" />
        <StatCard
          label="Reconciliation job"
          value={when(o.reconcileLastRunAt)}
          hint="Runs every 10 minutes"
        />
      </div>
    </div>
  );
}
