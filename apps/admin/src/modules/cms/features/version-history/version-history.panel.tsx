import { errorText } from "@/lib/error-text";
import { Loader } from "@orvistra/ui/app/loader";
import type { ContentKey } from "@orvistra/content/schemas";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { useVersionHistory } from "./use-version-history";

/** Published versions, newest first, each one can be published again. UI only; see useVersionHistory. */
export function VersionHistoryPanel({ entryKey }: { entryKey: ContentKey }) {
  const locale = "en";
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
        <CardTitle className="text-base">Published versions</CardTitle>
      </CardHeader>
      <CardContent>
        {versions.isPending && <Loader className="py-4" />}
        {versions.isError && <p className="text-sm font-semibold text-error">{errorText(versions.error)}</p>}
        {versions.data?.length === 0 && <p className="text-sm text-muted-foreground">Nothing published yet.</p>}
        <ul className="divide-y divide-border">
          {versions.data?.map((version) => (
            <li key={version.version} className="flex items-start justify-between gap-2 py-3">
              <div className="space-y-0.5 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  {`Version ${String(version.version)}`}
                  {version.live && <Badge variant="ok">Live</Badge>}
                </div>
                <div className="text-muted-foreground">
                  {version.publishedByName
                    ? `${dateFormat.format(new Date(version.publishedAt))} by ${version.publishedByName}`
                    : dateFormat.format(new Date(version.publishedAt))}
                </div>
                {version.rolledBackFrom !== null && (
                  <div className="text-muted-foreground">{`Copy of version ${String(version.rolledBackFrom)}`}</div>
                )}
              </div>
              {!version.live && (
                <Button variant="outline" size="sm" onClick={() => setConfirming(version.version)}>
                  Publish again
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{`Publish version ${String(confirming ?? "")} again?`}</DialogTitle>
            <DialogDescription>It becomes the live version, and the landing shows it. The draft is reset to it, so unpublished changes in the draft are discarded.</DialogDescription>
          </DialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={rollingBack}>
              Cancel
            </Button>
            <Button
              loading={rollingBack}
              onClick={() => confirming !== null && rollback(confirming, { onSuccess: () => setConfirming(null) })}
            >
              {`Publish version ${String(confirming ?? "")}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
