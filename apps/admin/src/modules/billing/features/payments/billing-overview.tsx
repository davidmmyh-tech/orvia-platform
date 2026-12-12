import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Card, CardContent } from "@orvia/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import { billingOverviewQuery } from "../../shared/billing-queries";
import { money, when } from "../../shared/billing-labels";

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="space-y-1 pt-6">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <p className="font-display text-2xl font-semibold">{value}</p>
        {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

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
        <Tile label="Active subscriptions" value={String(o.active)} />
        <Tile label="Past due" value={String(o.pastDue)} hint="Retrying the renewal" />
        <Tile label="Waiting for first payment" value={String(o.pendingPayment)} />
        <Tile label="Refund requests waiting" value={String(o.openRefundRequests)} />
        {o.revenue.map((r) => (
          <Tile
            key={r.currency}
            label={`Revenue, last ${o.days.length} days (${r.currency})`}
            value={money(
              r.values.reduce((sum, v) => sum + v, 0),
              r.currency,
            )}
            hint={r.simulated ? "Includes test payments" : undefined}
          />
        ))}
        <Tile label="Renewals job" value={when(o.renewalsLastRunAt)} hint="Runs daily" />
        <Tile
          label="Reconciliation job"
          value={when(o.reconcileLastRunAt)}
          hint="Runs every 10 minutes"
        />
      </div>
    </div>
  );
}
