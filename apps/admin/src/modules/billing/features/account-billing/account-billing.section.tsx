import { errorText } from "@/lib/error-text";
import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { accountBillingQuery } from "../../shared/billing-queries";
import {
  day,
  END_REASON_LABELS,
  money,
  PAYMENT_STATUS,
  PERIOD_LABELS,
  REFUND_STATUS,
  SUBSCRIPTION_STATUS,
  when,
} from "../../shared/billing-labels";

type Props = {
  accountId: string;
  /** The way to give it a plan, shown while it has none (given-plans.md). */
  givePlan: ReactNode;
  /** Ending a plan staff gave, shown while that is possible. */
  endPlan: ReactNode;
};

/** An account's billing on its admin page: subscription, periods and payments. */
export function AccountBillingSection({ accountId, givePlan, endPlan }: Props) {
  const billing = useQuery(accountBillingQuery(accountId));
  if (billing.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(billing.error)}</AlertDescription>
      </Alert>
    );
  }
  const b = billing.data;
  const sub = b?.subscription;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Billing</h2>
        {b && (!sub || sub.status === "canceled") && givePlan}
      </div>
      <p className="text-sm text-muted-foreground">No card is kept: the owner pays each period on the provider's page.</p>
      {sub && (
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={SUBSCRIPTION_STATUS[sub.status].tone}>
            {SUBSCRIPTION_STATUS[sub.status].label}
          </Badge>
          {sub.simulated && <Badge variant="warn">Test</Badge>}
          <span>
            {`${sub.currentPeriod?.name.en ?? sub.package.key}, ${PERIOD_LABELS[sub.period]}`}
            {sub.cancelAtPeriodEnd && ", ends at period end"}
            {sub.scheduledChange &&
              `, changes to ${sub.scheduledChange.package.key} (${PERIOD_LABELS[sub.scheduledChange.period]}) at renewal`}
            {sub.nextPeriod === "paid" && ", next period paid"}
            {sub.nextPeriod === "pending" && ", next period's payment pending"}
            {sub.endReason && `: ${END_REASON_LABELS[sub.endReason]}`}
          </span>
        </div>
      )}
      {b && !sub && <p>No subscription.</p>}
      {b?.givenPlan && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <p>{`Given free ${when(b.givenPlan.givenAt)}${b.givenPlan.givenByName ? ` by ${b.givenPlan.givenByName}` : ""}: ${b.givenPlan.reason}`}</p>
          {b.givenPlan.canEnd && endPlan}
        </div>
      )}

      <h3 className="font-semibold">Periods</h3>
      <Table aria-busy={billing.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Price</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {billing.isPending && <TableLoadingRows columns={4} />}
          {b?.periods.length === 0 && <TableEmpty colSpan={4} title="No periods." />}
          {b?.periods.map((p) => (
            <TableRow key={p.number}>
              <TableRowHeader>{p.number}</TableRowHeader>
              <TableCell>{`${day(p.startsAt)} to ${day(p.endsAt)}`}</TableCell>
              <TableCell>{`${p.name.en}, ${PERIOD_LABELS[p.period]}`}</TableCell>
              <TableCell>{p.given ? "Given free" : money(p.amount, p.currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <h3 className="font-semibold">Payments</h3>
      <Table aria-busy={billing.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Receipt</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>State</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {billing.isPending && <TableLoadingRows columns={4} />}
          {b?.payments.length === 0 && <TableEmpty colSpan={4} title="No payments." />}
          {b?.payments.map((p) => (
            <TableRow key={p.id}>
              <TableRowHeader>{when(p.settledAt ?? p.createdAt)}</TableRowHeader>
              <TableCell>{p.receiptNumber ?? "—"}</TableCell>
              <TableCell>{`${p.kind === "refund" ? "−" : ""}${money(p.amount, p.currency)}${p.simulated ? " (test)" : ""}`}</TableCell>
              <TableCell>
                <Badge variant={PAYMENT_STATUS[p.status].tone}>
                  {PAYMENT_STATUS[p.status].label}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {b && b.refundRequests.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Refund requests</h3>
          <ul className="space-y-1">
            {b.refundRequests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <Badge variant={REFUND_STATUS[r.status].tone}>
                  {REFUND_STATUS[r.status].label}
                </Badge>
                <Link
                  to="/billing/refunds/$requestId"
                  params={{ requestId: r.id }}
                  className="underline-offset-4 hover:underline"
                >
                  {`${when(r.createdAt)}, ${money(r.paid, r.currency)}`}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
