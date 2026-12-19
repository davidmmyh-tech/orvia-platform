import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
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
import { paymentsQuery } from "../../shared/billing-queries";
import { money, PAYMENT_STATUS, SLOT_LABELS, when } from "../../shared/billing-labels";
import type { AdminPayment, PaymentsFilter } from "../../shared/billing.service";
import { BillingOverviewTiles } from "./billing-overview";

const ALL = "all";

type Props = {
  filter: PaymentsFilter;
  onFilter: (next: PaymentsFilter) => void;
  accountLink: (accountId: string, children: ReactNode) => ReactNode;
};

/** Every payment and refund, newest first, filtered by slot and state, under the billing numbers. Staff admins only. */
export function PaymentsPage({ filter, onFilter, accountLink }: Props) {
  const payments = useQuery(paymentsQuery(filter));
  const page = payments.data;
  const pages = page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1;
  const set = (patch: Partial<PaymentsFilter>) =>
    onFilter({ ...filter, page: undefined, ...patch });
  const what = (p: AdminPayment) =>
    p.kind === "refund"
      ? "Refund"
      : p.packageName
        ? `${p.packageName.en}, ${p.purpose === "renewal" ? "renewal" : "start"}`
        : p.purpose === "line"
          ? "Renewing line"
          : "Charge";

  return (
    <section className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Payments</h1>
        <p className="text-muted-foreground">
          Amounts never add up across currencies. Test payments moved no money.
        </p>
      </div>
      <BillingOverviewTiles />
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="filter-slot">Slot</Label>
          <Select
            value={filter.slot ?? ALL}
            onValueChange={(v) =>
              set({ slot: v === ALL ? undefined : (v as PaymentsFilter["slot"]) })
            }
          >
            <SelectTrigger id="filter-slot" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All slots</SelectItem>
              <SelectItem value="egypt">Egypt</SelectItem>
              <SelectItem value="global">Global</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-status">State</Label>
          <Select
            value={filter.status ?? ALL}
            onValueChange={(v) =>
              set({ status: v === ALL ? undefined : (v as PaymentsFilter["status"]) })
            }
          >
            <SelectTrigger id="filter-status" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All states</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="succeeded">Succeeded</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {payments.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(payments.error)}</AlertDescription>
        </Alert>
      )}
      <Table aria-busy={payments.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Receipt</TableHead>
            <TableHead>For</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Slot, provider</TableHead>
            <TableHead>Account</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.isPending && <TableLoadingRows columns={7} />}
          {page?.items.length === 0 && <TableEmpty colSpan={7} title="No payments match." />}
          {page?.items.map((p) => (
            <TableRow key={p.id}>
              <TableRowHeader>{when(p.settledAt ?? p.createdAt)}</TableRowHeader>
              <TableCell>{p.receiptNumber ?? "—"}</TableCell>
              <TableCell>{what(p)}</TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-2">
                  {p.kind === "refund"
                    ? `−${money(p.amount, p.currency)}`
                    : money(p.amount, p.currency)}
                  {p.simulated && <Badge variant="warn">Test</Badge>}
                </span>
              </TableCell>
              <TableCell>
                <Badge variant={PAYMENT_STATUS[p.status].tone}>
                  {PAYMENT_STATUS[p.status].label}
                </Badge>
                {p.failureCode && (
                  <span className="block text-[13px] text-muted-foreground">{p.failureCode}</span>
                )}
              </TableCell>
              <TableCell>{`${SLOT_LABELS[p.slot]}, ${p.provider}`}</TableCell>
              <TableCell>{p.accountId ? accountLink(p.accountId, "Open") : "Deleted"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {page && pages > 1 && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-muted-foreground">{`Page ${page.page} of ${pages}`}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={page.page <= 1}
            onClick={() => onFilter({ ...filter, page: page.page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page.page >= pages}
            onClick={() => onFilter({ ...filter, page: page.page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
