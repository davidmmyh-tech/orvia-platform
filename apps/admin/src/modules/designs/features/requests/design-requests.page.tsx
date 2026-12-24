import { CURRENCY, formatMoney } from "@orvistra/content";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import { STATUS_LABELS, STATUS_ORDER, STATUS_TONE } from "../../shared/design-labels";
import {
  type DesignStatus,
  designRequestsQuery,
  type StaffDesignRequestRow,
} from "../../shared/designs.service";
import { DesignPriceSection } from "./design-price.section";

const COLUMNS = 5;
const OPEN = "open";
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/**
 * Custom design requests (sites/custom-designs.md): those that have not ended, oldest in their
 * status first, or one status; the count in each status and how many are stuck; and the default
 * price. Staff admins only. UI only.
 */
export function DesignRequestsPage({
  status,
  onStatus,
  requestLink,
}: {
  status: DesignStatus | undefined;
  onStatus: (status: DesignStatus | undefined) => void;
  requestLink: (row: StaffDesignRequestRow, children: ReactNode) => ReactNode;
}) {
  const list = useQuery(designRequestsQuery(status));
  const counts = list.data?.counts ?? [];
  const countOf = (s: DesignStatus) => counts.find((c) => c.status === s);
  const stuck = counts.reduce((sum, c) => sum + c.stuck, 0);
  const waiting = (["submitted", "in_review", "changes_requested"] as const).reduce(
    (sum, s) => sum + (countOf(s)?.count ?? 0),
    0,
  );

  return (
    <section className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Design requests</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Stores asking for a design of their own. Review each, accept it at a price or decline it
          with a reason the merchant reads, then release the private template made for it. Every
          action is audited.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Waiting for staff"
          value={list.data ? waiting.toLocaleString("en") : "—"}
        />
        <StatCard
          label="In progress"
          value={list.data ? (countOf("in_progress")?.count ?? 0).toLocaleString("en") : "—"}
        />
        <StatCard label="Stuck" value={list.data ? stuck.toLocaleString("en") : "—"} />
      </div>

      <DesignPriceSection />

      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="designs-status">Show</Label>
        <Select
          value={status ?? OPEN}
          onValueChange={(value) => onStatus(value === OPEN ? undefined : (value as DesignStatus))}
        >
          <SelectTrigger id="designs-status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OPEN}>Not ended</SelectItem>
            {STATUS_ORDER.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABELS[s]} ({(countOf(s)?.count ?? 0).toLocaleString("en")})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The requests could not be read. {errorText(list.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {list.isSuccess && list.data.requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {status
            ? `No request is ${STATUS_LABELS[status].toLowerCase()}.`
            : "No request is waiting. New ones appear here as stores send them."}
        </p>
      ) : (
        !list.isError && (
          <Table aria-busy={list.isPending || undefined}>
            <TableHeader>
              <TableRow>
                <TableHead>Store</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>In it since</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Sent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isPending && <TableLoadingRows columns={COLUMNS} />}
              {list.data?.requests.map((row) => (
                <TableRow key={row.id}>
                  <TableRowHeader>
                    {requestLink(row, <bdi className="font-semibold">{row.workspaceName}</bdi>)}
                    {row.ownerName && (
                      <span className="block text-sm text-muted-foreground">
                        <bdi>{row.ownerName}</bdi>
                      </span>
                    )}
                  </TableRowHeader>
                  <TableCell>
                    <span className="flex flex-wrap gap-2">
                      <Badge variant={STATUS_TONE[row.status]}>{STATUS_LABELS[row.status]}</Badge>
                      {row.stuck && <Badge variant="bad">Stuck</Badge>}
                    </span>
                  </TableCell>
                  <TableCell>{dateFormat.format(new Date(row.statusSince))}</TableCell>
                  <TableCell className="tabular-nums">
                    {row.paidWith === "free"
                      ? "Free design"
                      : row.price === null
                        ? "—"
                        : formatMoney(row.price, CURRENCY, "en")}
                  </TableCell>
                  <TableCell>{dateFormat.format(new Date(row.createdAt))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      )}
    </section>
  );
}
