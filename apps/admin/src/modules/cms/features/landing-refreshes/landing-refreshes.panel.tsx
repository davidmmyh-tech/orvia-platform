import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@orvistra/ui/ui/table";
import { Rocket } from "lucide-react";
import { REFRESH_STATUS_LABELS, refreshReason } from "../../shared/cms-labels";
import type { LandingRefresh } from "../../shared/cms.service";
import { useLandingRefreshes } from "./use-landing-refreshes";

const STATUS_VARIANT: Record<LandingRefresh["status"], "info" | "ok" | "bad" | "off"> = {
  queued: "info",
  running: "info",
  succeeded: "ok",
  failed: "bad",
  skipped: "off",
};

/** The latest landing refreshes and their result; a failed one can be retried. UI only; see useLandingRefreshes. */
export function LandingRefreshesPanel() {
  const locale = "en";
  const { refreshes, retry, retryingId, retryError } = useLandingRefreshes();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const reasonOf = (refresh: LandingRefresh) => {
    if (refresh.status === "skipped") return "No landing address is set on this server.";
    if (!refresh.errorCode) return "";
    return refreshReason(refresh.errorCode);
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">Landing refreshes</h2>
        <p className="text-sm text-muted-foreground">Each publish tells the landing to show the new content. Publishes close together share one refresh.</p>
      </div>
      {(refreshes.isError || retryError) && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(retryError ?? refreshes.error)}</AlertDescription>
        </Alert>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Requested</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Attempts</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead className="text-end">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {refreshes.data?.length === 0 && (
            <TableEmpty colSpan={5} icon={<Rocket aria-hidden />} title="No refreshes yet." />
          )}
          {refreshes.data?.map((refresh) => (
            <TableRow key={refresh.id}>
              <TableCell>
                {refresh.requestedByName
                  ? `${dateFormat.format(new Date(refresh.requestedAt))} by ${refresh.requestedByName}`
                  : dateFormat.format(new Date(refresh.requestedAt))}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[refresh.status]}>{REFRESH_STATUS_LABELS[refresh.status]}</Badge>
              </TableCell>
              <TableCell>{refresh.attempts}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{reasonOf(refresh)}</TableCell>
              <TableCell className="text-end">
                {refresh.status === "failed" && (
                  <Button variant="outline" size="sm" loading={retryingId === refresh.id} onClick={() => retry(refresh.id)}>
                    Retry
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
