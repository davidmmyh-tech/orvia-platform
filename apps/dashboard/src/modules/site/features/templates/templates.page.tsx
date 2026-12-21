import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { ChooseTemplateDialog } from "./choose-template.dialog";
import { type OfferedTemplate, offeredTemplates, useTemplatePreview, useTemplates } from "./use-templates";

/**
 * The store's templates (sites/templates.md, "Changing template"): each one's name and whom it
 * suits, and beside them the store itself drawn in the one being looked at. UI only; see
 * use-templates.
 */
export function TemplatesPage({ workspaceId, back }: { workspaceId: string; back: (label: string) => ReactNode }) {
  const { t } = useT();
  const { offer, link } = useTemplates(workspaceId);

  if (offer.isPending) return <PageLoader label={t("template.loading")} />;
  if (offer.isError) {
    const notSetUp = offer.error instanceof ApiError && offer.error.errorCode === "store_not_set_up";
    return (
      <Alert variant={notSetUp ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>{notSetUp ? t("template.notSetUp") : `${t("template.loadFailed")} ${t(errorKeyOf(offer.error))}`}</span>
          {notSetUp ? (
            back(t("template.back"))
          ) : (
            <Button variant="outline" size="sm" onClick={() => void offer.refetch()}>
              {t("common.retry")}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  const offered = offeredTemplates(offer.data);
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="-ms-3">{back(t("template.back"))}</div>
        <h1 className="font-display text-2xl font-semibold">{t("template.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t(offer.data.canEdit ? "template.intro" : "template.intro.member")}</p>
      </header>
      {offered ? (
        <Chooser workspaceId={workspaceId} offered={offered} current={offer.data.current} isPublic={offer.data.public} canEdit={offer.data.canEdit} link={link} />
      ) : (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{t("template.reload")}</span>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              {t("template.reload.action")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function Chooser({ workspaceId, offered, current, isPublic, canEdit, link }: { workspaceId: string; offered: OfferedTemplate[]; current: string; isPublic: boolean; canEdit: boolean; link: ReturnType<typeof useTemplates>["link"] }) {
  const { t, locale } = useT();
  const previewUrl = link.data;
  const { looked, look, setFrame } = useTemplatePreview(offered, current, previewUrl);
  const [changed, setChanged] = useState(false);
  const name = looked.name[locale];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-5">
        <ul aria-label={t("template.list")} className="space-y-3">
          {offered.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={item.key === looked.key}
                onClick={() => {
                  look(item.key);
                  setChanged(false);
                }}
                className="w-full space-y-1.5 rounded-2xl border border-border bg-card p-5 text-start transition hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
              >
                <span className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-lg font-semibold">{item.name[locale]}</span>
                  {item.key === current && <Badge variant="ok">{t("template.current")}</Badge>}
                </span>
                <span className="block text-sm text-muted-foreground">{item.summary[locale]}</span>
              </button>
            </li>
          ))}
        </ul>
        {/* The same room in every state, so nothing under it moves. */}
        <div className="flex min-h-11 items-center">
          <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {looked.key === current ? t(changed ? "template.done" : "template.using", { name }) : null}
          </p>
          {looked.key !== current && canEdit && <ChooseTemplateDialog workspaceId={workspaceId} templateKey={looked.key} name={name} isPublic={isPublic} onDone={() => setChanged(true)} />}
        </div>
        <p className="text-sm text-muted-foreground">{t("template.kept")}</p>
      </div>

      <div className="flex h-[70vh] min-h-96 flex-col overflow-hidden rounded-2xl border border-border bg-card lg:sticky lg:top-6">
        {previewUrl ? (
          // The store's real page. It may run its own scripts and nothing more: it cannot move this window.
          <iframe ref={setFrame} src={previewUrl} title={t("template.preview.title", { name })} sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" className="min-h-0 w-full flex-1 border-0 bg-white" />
        ) : link.isError ? (
          <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
            <p>
              {t("template.preview.failed")} {t(errorKeyOf(link.error))}
            </p>
            <Button variant="outline" size="sm" onClick={() => void link.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : (
          <div className="m-auto p-6">
            <Loader label={t("template.preview.loading")} />
          </div>
        )}
      </div>
    </div>
  );
}
