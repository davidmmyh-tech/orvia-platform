import { errorText } from "@/lib/error-text";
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
import { refundRequestsQuery } from "../../shared/billing-queries";
import { money, REFUND_STATUS, when } from "../../shared/billing-labels";
import type { RefundRequestSummary } from "../../shared/billing.service";

/** Refund requests, waiting ones first. Nothing is refunded until staff approve. Staff admins only. */
export function RefundsPage({
  requestLink,
}: {
  requestLink: (request: RefundRequestSummary, children: ReactNode) => ReactNode;
}) {
  const requests = useQuery(refundRequestsQuery);
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Refund requests</h1>
        <p className="text-muted-foreground">
          Owners ask; you decide. Approving refunds through the provider that took the payment and
          ends the subscription.
        </p>
      </div>
      {requests.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(requests.error)}</AlertDescription>
        </Alert>
      )}
      <Table aria-busy={requests.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Asked</TableHead>
            <TableHead>Receipt</TableHead>
            <TableHead>Paid</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Reason</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.isPending && <TableLoadingRows columns={5} />}
          {requests.data?.length === 0 && <TableEmpty colSpan={5} title="No refund requests." />}
          {requests.data?.map((r) => (
            <TableRow key={r.id}>
              <TableRowHeader>{requestLink(r, when(r.createdAt))}</TableRowHeader>
              <TableCell>{r.receiptNumber ?? "—"}</TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-2">
                  {money(r.paid, r.currency)}
                  {r.simulated && <Badge variant="warn">Test</Badge>}
                </span>
              </TableCell>
              <TableCell>
                <Badge variant={REFUND_STATUS[r.status].tone}>
                  {REFUND_STATUS[r.status].label}
                </Badge>
              </TableCell>
              <TableCell className="max-w-sm truncate">{r.reason}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
