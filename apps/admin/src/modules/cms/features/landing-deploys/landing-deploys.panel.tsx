import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@orvia/ui/ui/table";
import { Rocket } from "lucide-react";
import { DEPLOY_STATUS_LABELS, deployReason } from "../../shared/cms-labels";
import type { LandingDeploy } from "../../shared/cms.service";
import { useLandingDeploys } from "./use-landing-deploys";

const STATUS_VARIANT: Record<LandingDeploy["status"], "info" | "ok" | "bad" | "off"> = {
  queued: "info",
  running: "info",
  succeeded: "ok",
  failed: "bad",
  skipped: "off",
};

/** The latest landing refreshes and their result; a failed one can be retried. UI only; see useLandingDeploys. */
export function LandingDeploysPanel() {
  const locale = "en";
  const { deploys, retry, retryingId, retryError } = useLandingDeploys();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const reasonOf = (deploy: LandingDeploy) => {
    if (deploy.status === "skipped") return "No landing address is set on this server.";
    if (!deploy.errorCode) return "";
    return deployReason(deploy.errorCode);
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">Landing refreshes</h2>
        <p className="text-sm text-muted-foreground">Each publish tells the landing to show the new content. Publishes close together share one refresh.</p>
      </div>
      {(deploys.isError || retryError) && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(retryError ?? deploys.error)}</AlertDescription>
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
          {deploys.data?.length === 0 && (
            <TableEmpty colSpan={5} icon={<Rocket aria-hidden />} title="No refreshes yet." />
          )}
          {deploys.data?.map((deploy) => (
            <TableRow key={deploy.id}>
              <TableCell>
                {deploy.requestedByName
                  ? `${dateFormat.format(new Date(deploy.requestedAt))} by ${deploy.requestedByName}`
                  : dateFormat.format(new Date(deploy.requestedAt))}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[deploy.status]}>{DEPLOY_STATUS_LABELS[deploy.status]}</Badge>
              </TableCell>
              <TableCell>{deploy.attempts}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{reasonOf(deploy)}</TableCell>
              <TableCell className="text-end">
                {deploy.status === "failed" && (
                  <Button variant="outline" size="sm" loading={retryingId === deploy.id} onClick={() => retry(deploy.id)}>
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
