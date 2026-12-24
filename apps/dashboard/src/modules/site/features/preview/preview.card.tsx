import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { ExternalLink } from "lucide-react";
import { useT } from "@/lib/i18n";
import { ResetPreviewDialog } from "./reset-preview.dialog";
import { usePreviewLink } from "./use-preview";

/**
 * The store's preview (sites/preview.md): a link that opens the draft in a new tab and can be
 * shared. `canReset`: the owner and admins, who can end the link. UI only; see use-preview.
 */
export function PreviewCard({ workspaceId, canReset }: { workspaceId: string; canReset: boolean }) {
  const { t } = useT();
  const { link, copy, copyLink } = usePreviewLink(workspaceId);

  return (
    <section aria-labelledby="store-preview-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="store-preview-title" className="text-lg font-semibold">
              {t("site.preview.title")}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <p>{t("site.preview.intro")}</p>
            <p className="text-sm text-muted-foreground">{t("site.preview.share")}</p>
          </div>
          {link.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {t("site.preview.loadFailed")} {t(errorKeyOf(link.error))}
                </span>
                <Button variant="outline" size="sm" onClick={() => link.refetch()}>
                  {t("common.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {/* A real link, so the browser opens the tab itself and no pop-up blocker is in the way. */}
              {link.data ? (
                <Button asChild>
                  <a href={link.data} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden />
                    {t("site.preview.open")}
                  </a>
                </Button>
              ) : (
                <Button loading disabled>
                  {t("site.preview.open")}
                </Button>
              )}
              <Button variant="outline" disabled={!link.data} onClick={() => void copyLink()}>
                {t("site.preview.copy")}
              </Button>
              {canReset && <ResetPreviewDialog workspaceId={workspaceId} />}
            </div>
          )}
          {/* The line keeps its place, so the answer to Copy moves nothing. */}
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {copy === "copied"
              ? t("site.preview.copied")
              : copy === "failed"
                ? t("site.preview.copyFailed")
                : ""}
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
