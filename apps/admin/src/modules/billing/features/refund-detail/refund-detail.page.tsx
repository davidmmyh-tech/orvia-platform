import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { refundRequestQuery } from "../../shared/billing-queries";
import {
  day,
  money,
  PERIOD_LABELS,
  REFUND_STATUS,
  SUBSCRIPTION_STATUS,
  when,
} from "../../shared/billing-labels";
import { ApproveRefundDialog, RefuseRefundDialog } from "./decide-refund.dialogs";

/** One refund request: what was paid, how much of the period was used, and the decision. Staff admins only. */
export function RefundDetailPage({
  requestId,
  accountLink,
}: {
  requestId: string;
  accountLink: (accountId: string, children: ReactNode) => ReactNode;
}) {
  const request = useQuery(refundRequestQuery(requestId));
  if (request.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(request.error)}</AlertDescription>
      </Alert>
    );
  }
  const r = request.data;
  if (!r) return <div aria-busy className="h-40" />;
  const p = r.payment;
  const rows: [string, ReactNode][] = [
    ["Asked", when(r.createdAt)],
    [
      "Payment",
      `${p.receiptNumber ?? "No receipt"}, ${money(r.paid, r.currency)}, ${when(p.settledAt ?? p.createdAt)}`,
    ],
    [
      "For",
      p.packageName && p.period
        ? `${p.packageName.en}, ${PERIOD_LABELS[p.period]}`
        : p.purpose === "line"
          ? "A renewing line. Refunding ends its slot; the plan stays."
          : "—",
    ],
    [
      "Paid period",
      r.period
        ? `${day(r.period.startsAt)} to ${day(r.period.endsAt)}, ${Math.round(r.period.used * 100)}% used`
        : "—",
    ],
    ["Left to refund", money(r.refundable, r.currency)],
    [
      "Subscription",
      r.subscriptionStatus ? SUBSCRIPTION_STATUS[r.subscriptionStatus].label : "None",
    ],
    ["Account", r.accountId ? accountLink(r.accountId, "Open the account") : "Deleted"],
  ];
  if (r.status !== "requested") {
    rows.push(["Decided", `${when(r.decidedAt)} by ${r.decidedBy ?? "staff"}`]);
    if (r.amount != null) rows.push(["Refunded", money(r.amount, r.currency)]);
    if (r.staffReason) rows.push(["Staff reason", r.staffReason]);
  }

  return (
    <section className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold">Refund request</h1>
        <Badge variant={REFUND_STATUS[r.status].tone}>{REFUND_STATUS[r.status].label}</Badge>
        {r.simulated && <Badge variant="warn">Test</Badge>}
      </div>
      <Card>
        <CardContent className="space-y-6 pt-6">
          <blockquote className="border-s-4 ps-4 whitespace-pre-wrap">{r.reason}</blockquote>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {r.status === "requested" && (
            <div className="flex flex-wrap gap-3">
              {r.refundable > 0 && <ApproveRefundDialog request={r} />}
              <RefuseRefundDialog request={r} />
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
