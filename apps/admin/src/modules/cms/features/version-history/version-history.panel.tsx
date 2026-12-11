import { Loader } from "@orvia/ui/app/loader";
import type { ContentKey } from "@orvia/content/schemas";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvia/ui/ui/dialog";
import { useState } from "react";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
import { useVersionHistory } from "./use-version-history";

/** Published versions, newest first, each one can be published again. UI only; see useVersionHistory. */
export function VersionHistoryPanel({ entryKey }: { entryKey: ContentKey }) {
  const { t, locale } = useT();
  const { versions, rollback, rollingBack, error, resetError } = useVersionHistory(entryKey);
  const [confirming, setConfirming] = useState<number | null>(null);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const close = () => {
    if (rollingBack) return; // stays open until the API answers
    setConfirming(null);
    resetError();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("cms.versions.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {versions.isPending && <Loader className="py-4" />}
        {versions.isError && <p className="text-sm font-semibold text-error">{t(errorKeyOf(versions.error))}</p>}
        {versions.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("cms.versions.empty")}</p>}
        <ul className="divide-y divide-border">
          {versions.data?.map((version) => (
            <li key={version.version} className="flex items-start justify-between gap-2 py-3">
              <div className="space-y-0.5 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  {t("cms.versions.version", { version: String(version.version) })}
                  {version.live && <Badge variant="ok">{t("cms.versions.live")}</Badge>}
                </div>
                <div className="text-muted-foreground">
                  {version.publishedByName
                    ? t("cms.savedBy", { time: dateFormat.format(new Date(version.publishedAt)), name: version.publishedByName })
                    : dateFormat.format(new Date(version.publishedAt))}
                </div>
                {version.rolledBackFrom !== null && (
                  <div className="text-muted-foreground">{t("cms.versions.rolledBackFrom", { version: String(version.rolledBackFrom) })}</div>
                )}
              </div>
              {!version.live && (
                <Button variant="outline" size="sm" onClick={() => setConfirming(version.version)}>
                  {t("cms.versions.rollback")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("cms.versions.confirmTitle", { version: String(confirming ?? "") })}</DialogTitle>
            <DialogDescription>{t("cms.versions.confirmBody")}</DialogDescription>
          </DialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={rollingBack}>
              {t("common.cancel")}
            </Button>
            <Button
              loading={rollingBack}
              onClick={() => confirming !== null && rollback(confirming, { onSuccess: () => setConfirming(null) })}
            >
              {t("cms.versions.confirm", { version: String(confirming ?? "") })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
