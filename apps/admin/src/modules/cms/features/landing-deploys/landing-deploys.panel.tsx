import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@orvia/ui/ui/table";
import { Rocket } from "lucide-react";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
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
  const { t, locale } = useT();
  const { deploys, retry, retryingId, retryError } = useLandingDeploys();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const reasonOf = (deploy: LandingDeploy) => {
    if (deploy.status === "skipped") return t("cms.deploys.skippedHint");
    if (!deploy.errorCode) return "";
    const { key, values } = deployReason(deploy.errorCode);
    return t(key, values);
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">{t("cms.deploys.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("cms.deploys.description")}</p>
      </div>
      {(deploys.isError || retryError) && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(retryError ?? deploys.error))}</AlertDescription>
        </Alert>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("cms.deploys.column.requested")}</TableHead>
            <TableHead>{t("cms.deploys.column.status")}</TableHead>
            <TableHead>{t("cms.deploys.column.attempts")}</TableHead>
            <TableHead>{t("cms.deploys.column.reason")}</TableHead>
            <TableHead className="text-end">{t("cms.column.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {deploys.data?.length === 0 && (
            <TableEmpty colSpan={5} icon={<Rocket aria-hidden />} title={t("cms.deploys.empty")} />
          )}
          {deploys.data?.map((deploy) => (
            <TableRow key={deploy.id}>
              <TableCell>
                {deploy.requestedByName
                  ? t("cms.savedBy", { time: dateFormat.format(new Date(deploy.requestedAt)), name: deploy.requestedByName })
                  : dateFormat.format(new Date(deploy.requestedAt))}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[deploy.status]}>{t(DEPLOY_STATUS_LABELS[deploy.status])}</Badge>
              </TableCell>
              <TableCell>{deploy.attempts}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{reasonOf(deploy)}</TableCell>
              <TableCell className="text-end">
                {deploy.status === "failed" && (
                  <Button variant="outline" size="sm" loading={retryingId === deploy.id} onClick={() => retry(deploy.id)}>
                    {t("cms.deploys.retry")}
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
