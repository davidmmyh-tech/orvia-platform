import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { RateOutput } from "@/lib/feedback/rate-output";
import { useT } from "@/lib/i18n";
import { endedText } from "./fill-texts";
import type { SiteEditor } from "./use-site-editor";
import type { SiteFillState } from "./use-site-fill";

/** The site, or its template, is newer than this page: the page is what is old. */
export function OutOfDate({ onReload }: { onReload?: () => void }) {
  const { t } = useT();
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>{t("site.editor.outOfDate")}</span>
        <Button variant="outline" size="sm" onClick={onReload ?? (() => window.location.reload())}>
          {t("site.editor.reload")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/**
 * What the editor has to say, under its bar and across the whole screen, so it is read with the
 * settings hidden too: a save that failed, a site changed elsewhere, how a run ended, the answer
 * given to a proposal. Nothing to say, nothing drawn. UI only.
 */
export function EditorNotices({
  workspaceId,
  editor,
  fill,
  onReload,
}: {
  workspaceId: string;
  editor: Pick<SiteEditor, "outOfDate" | "saveError" | "retry">;
  fill: SiteFillState;
  onReload: () => void;
}) {
  const { t } = useT();
  let notice: ReactNode = null;
  if (editor.outOfDate) notice = <OutOfDate onReload={onReload} />;
  else if (editor.saveError !== null)
    notice = (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {t("site.editor.saveFailed")} {t(errorKeyOf(editor.saveError))}
          </span>
          <Button variant="outline" size="sm" onClick={editor.retry}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  else if (fill.ended)
    // How the run this page watched ended: what it wrote is in the settings, or why it wrote nothing.
    notice = (
      <Alert variant={fill.ended.status === "done" ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>{endedText(fill.ended, t)}</span>
          {fill.ended.status === "done" && (
            <RateOutput workspaceId={workspaceId} kind="site_fill" outputId={fill.ended.id} />
          )}
          <Button variant="outline" size="sm" onClick={fill.dismiss}>
            {t("site.fill.dismiss")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  else if (fill.decided)
    notice = (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {t(fill.decided === "approve" ? "site.proposal.approved" : "site.proposal.discarded")}
          </span>
          <Button variant="outline" size="sm" onClick={fill.dismissDecided}>
            {t("site.fill.dismiss")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  return notice && <div className="border-b border-border bg-card px-4 py-3">{notice}</div>;
}
