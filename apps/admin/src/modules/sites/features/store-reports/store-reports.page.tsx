import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { storeReportsQuery } from "../../shared/sites-queries";
import type { StoreReport, StoreReportStatus } from "../../shared/sites.service";
import { REASON_LABELS } from "../../shared/store-labels";
import { useCloseReport } from "./use-close-report";

type Props = {
  status: StoreReportStatus;
  onStatus: (status: StoreReportStatus) => void;
  /** The way to the reported store in the stores list. */
  storeLink: (report: StoreReport, children: ReactNode) => ReactNode;
  /** What staff can do to the reported store (suspend it): its own feature, given by the route. */
  storeActions: (report: StoreReport) => ReactNode;
};

const COLUMNS = 5;
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/**
 * What visitors reported about stores (sites/abuse-controls.md): open reports the oldest first.
 * Staff read each, act on the store if it needs it, and close the report. The store never sees
 * them. Staff admins only. UI only; see useCloseReport.
 */
export function StoreReportsPage({ status, onStatus, storeLink, storeActions }: Props) {
  const reports = useInfiniteQuery(storeReportsQuery(status));
  const { close, closing, failedFor, error } = useCloseReport();
  const items = reports.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Store reports</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Sent by visitors from the "Report this store" link on every store. Look at the store, suspend it if it breaks the rules, then close the report. A reporter's email is deleted 90 days after the report is closed.
        </p>
      </div>

      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="reports-status">Show</Label>
        <Select value={status} onValueChange={(value) => onStatus(value as StoreReportStatus)}>
          <SelectTrigger id="reports-status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {reports.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The reports could not be read. {errorText(reports.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void reports.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {failedFor && (
        <Alert variant="destructive">
          <AlertDescription>The report could not be closed. {errorText(error)}</AlertDescription>
        </Alert>
      )}

      {reports.isSuccess && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{status === "open" ? "No open reports. New ones appear here as visitors send them." : "No report has been closed yet."}</p>
      ) : (
        !reports.isError && (
          <Table aria-busy={reports.isPending || undefined}>
            <TableHeader>
              <TableRow>
                <TableHead>Store</TableHead>
                <TableHead>Reason and details</TableHead>
                <TableHead>Reporter</TableHead>
                <TableHead>{status === "open" ? "Sent" : "Closed"}</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.isPending && <TableLoadingRows columns={COLUMNS} />}
              {items.map((report) => (
                <TableRow key={report.id}>
                  <TableRowHeader>
                    {report.storeSlug ? (
                      storeLink(
                        report,
                        <bdi dir="ltr" className="font-semibold">
                          {report.storeSlug}
                        </bdi>,
                      )
                    ) : (
                      <span className="text-muted-foreground">No address</span>
                    )}
                    {report.storeSuspended && (
                      <Badge variant="bad" className="ms-2">
                        Suspended
                      </Badge>
                    )}
                  </TableRowHeader>
                  <TableCell className="max-w-md">
                    <span className="block font-medium">{REASON_LABELS[report.reason]}</span>
                    {/* A visitor's own words: shown as text, in whatever direction they were written. */}
                    {report.note ? (
                      <bdi className="block whitespace-pre-wrap break-words text-sm text-muted-foreground">{report.note}</bdi>
                    ) : (
                      <span className="block text-sm text-muted-foreground">No details given.</span>
                    )}
                  </TableCell>
                  <TableCell>{report.contactEmail ? <bdi dir="ltr">{report.contactEmail}</bdi> : <span className="text-muted-foreground">Not given</span>}</TableCell>
                  <TableCell>{dateTimeFormat.format(new Date(report.closedAt ?? report.createdAt))}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      {report.storeSlug && !report.storeSuspended && storeActions(report)}
                      {!report.closedAt && (
                        <Button size="sm" loading={closing === report.id} disabled={closing !== undefined} aria-label={`Close the report about ${report.storeSlug ?? "a store"}`} onClick={() => close(report.id)}>
                          Close
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      )}

      {reports.hasNextPage && (
        <Button variant="outline" loading={reports.isFetchingNextPage} onClick={() => void reports.fetchNextPage()}>
          Show more
        </Button>
      )}
    </section>
  );
}
