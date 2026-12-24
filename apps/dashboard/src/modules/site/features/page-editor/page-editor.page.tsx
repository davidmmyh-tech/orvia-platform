import { ApiError } from "@orvistra/api-client";
import { RateOutput } from "@/lib/feedback/rate-output";
import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { type Language, LANGUAGES } from "@orvistra/templates";
import { ExternalLink, Settings2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { PAGE_STATE_TONE } from "../../shared/page-state";
import type { StorePage } from "../../shared/pages.service";
import type { StoreSite } from "../../shared/site.service";
import { pictureErrorKey, runErrorKey } from "./ask-designer.schema";
import { AskDesignerDialog } from "./ask-designer.dialog";
import { CanvasArea } from "./canvas-area";
import { PageSettingsDialog } from "./page-settings.dialog";
import { type PageEditorState, usePageData, usePageEditor } from "./use-page-editor";
import { type PageRunState, usePageRun } from "./use-page-run";
import { LANGUAGE_NAME, type Template, templateOf } from "../../shared/template";

interface PageProps {
  workspaceId: string;
  pageId: string;
  /** The storage the account has left, for a picture uploaded from here; null when it has no limit. */
  leftBytes: number | null;
  back: (label: string) => ReactNode;
}

/**
 * The editor of a custom page (sites/custom-pages.md): the page itself in the middle, and one
 * panel beside it that shows what can be added, or the few choices of what is pressed. Every
 * change is saved to the draft; visitors see it when it is published. UI only.
 */
export function PageEditorPage(props: PageProps) {
  const { t } = useT();
  const { page, site, link } = usePageData(props.workspaceId, props.pageId);
  const run = usePageRun(props.workspaceId, props.pageId);
  const failed = page.error ?? site.error;
  if (failed) {
    const gone = failed instanceof ApiError && failed.status === 404;
    return (
      <Padded>
        <Alert variant={gone ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {gone
                ? t("pages.editor.gone")
                : `${t("pages.editor.loadFailed")} ${t(errorKeyOf(failed))}`}
            </span>
            {gone ? (
              props.back(t("pages.editor.back"))
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void Promise.all([page.isError && page.refetch(), site.isError && site.refetch()])
                }
              >
                {t("common.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </Padded>
    );
  }
  if (!page.data || !site.data)
    return (
      <Padded>
        <PageLoader label={t("pages.editor.loading")} />
      </Padded>
    );
  const template = templateOf(site.data);
  // A template or a version newer than this page: the page is what is old.
  if (!template)
    return (
      <Padded>
        <Reload text={t("site.editor.outOfDate")} onReload={() => window.location.reload()} />
      </Padded>
    );
  // A page read again starts a new editor.
  return (
    <Editor
      key={page.dataUpdatedAt}
      {...props}
      page={page.data}
      site={site.data}
      template={template}
      previewUrl={link.data}
      run={run}
      onReload={() => void page.refetch()}
    />
  );
}

const Padded = ({ children }: { children: ReactNode }) => (
  <div className="px-6 pt-7 pb-12 lg:px-8">{children}</div>
);

function Reload({ text, onReload }: { text: string; onReload: () => void }) {
  const { t } = useT();
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>{text}</span>
        <Button variant="outline" size="sm" onClick={onReload}>
          {t("site.editor.reload")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function Editor({
  workspaceId,
  leftBytes,
  back,
  page,
  site,
  template,
  previewUrl,
  run,
  onReload,
}: PageProps & {
  page: StorePage;
  site: StoreSite;
  template: Template;
  previewUrl: string | undefined;
  run: PageRunState;
  onReload: () => void;
}) {
  const { t, locale } = useT();
  const editor = usePageEditor(workspaceId, page, site, previewUrl);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const { status, publish } = editor;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-4 py-3 lg:px-6">
        {back(t("pages.editor.back"))}
        <div className="min-w-40 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate font-display text-lg font-semibold" dir="auto">
              {status.title[locale] || status.title.en || status.title.ar}
            </h1>
            <Badge variant={PAGE_STATE_TONE[status.state]}>
              {t(`pages.state.${status.state}`)}
            </Badge>
          </div>
          <p role="status" className="text-[13px] text-muted-foreground">
            {t(
              !status.canEdit
                ? "pages.editor.readOnly"
                : run.going
                  ? "pages.designer.writing"
                  : `pages.editor.${editor.saveState}`,
            )}
          </p>
        </div>
        {site.facts.languages.length > 1 && status.canEdit && !run.going && (
          <Tabs
            value={editor.language}
            onValueChange={(value) => void editor.showLanguage(value as Language)}
          >
            <TabsList aria-label={t("pages.editor.language")}>
              {LANGUAGES.filter((language) => site.facts.languages.includes(language)).map(
                (language) => (
                  <TabsTrigger key={language} value={language}>
                    {t(LANGUAGE_NAME[language])}
                  </TabsTrigger>
                ),
              )}
            </TabsList>
          </Tabs>
        )}
        {editor.previewHref && (
          <Button asChild variant="outline" size="sm">
            <a
              href={editor.previewHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void editor.flush()}
            >
              <ExternalLink aria-hidden />
              {t("pages.editor.preview")}
            </a>
          </Button>
        )}
        {status.canEdit && !run.going && (
          <>
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings2 aria-hidden />
              {t("pages.settings.open")}
            </Button>
            {status.state !== "draft" && (
              <Button
                variant="outline"
                size="sm"
                loading={publish.isPending && publish.variables === "draft"}
                disabled={publish.isPending}
                onClick={() => publish.mutate("draft")}
              >
                {t("pages.unpublish")}
              </Button>
            )}
            <Button
              size="sm"
              loading={publish.isPending && publish.variables === "public"}
              disabled={
                status.state === "public" && editor.saveState === "saved" && !editor.waiting
              }
              onClick={() => publish.mutate("public")}
            >
              {t("pages.publish")}
            </Button>
          </>
        )}
      </header>
      {run.going ? (
        <div className="m-auto max-w-md p-6 text-center">
          <PageLoader label={t("pages.designer.going")} />
        </div>
      ) : status.canEdit ? (
        <>
          <Notices workspaceId={workspaceId} editor={editor} run={run} onReload={onReload} />
          <Workspace
            key={editor.language}
            workspaceId={workspaceId}
            leftBytes={leftBytes}
            site={site}
            template={template}
            editor={editor}
            onAskDesigner={() => setAskOpen(true)}
          />
          {askOpen && (
            <AskDesignerDialog
              again={Object.values(editor.sources).some((source) => Boolean(source?.html))}
              hasPictures={Object.values(editor.sources).some(
                (source) => source?.html.includes("data-file=") ?? false,
              )}
              run={run}
              flush={editor.flush}
              onClose={() => setAskOpen(false)}
            />
          )}
          {settingsOpen && (
            <PageSettingsDialog
              workspaceId={workspaceId}
              page={status}
              site={site}
              onSaved={editor.setStatus}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </>
      ) : (
        <Padded>
          <p className="max-w-prose text-muted-foreground">{t("pages.editor.readOnly.body")}</p>
        </Padded>
      )}
    </div>
  );
}

const RULE_TEXT = {
  too_long: "pages.rule.too_long",
  too_many_nodes: "pages.rule.too_long",
  too_deep: "pages.rule.too_deep",
  too_many_pictures: "pages.rule.too_many_pictures",
  too_many_blocks: "pages.rule.too_many_blocks",
  unreadable: "pages.rule.unreadable",
} as const;

/** What went wrong with a save or with publishing, and what the page could not keep. */
function Notices({
  workspaceId,
  editor,
  run,
  onReload,
}: {
  workspaceId: string;
  editor: PageEditorState;
  run: PageRunState;
  onReload: () => void;
}) {
  const { t } = useT();
  const rule =
    editor.saveError instanceof ApiError
      ? editor.saveError.details.find(({ field }) => field === "html")?.rule
      : undefined;
  // A block or a picture still to be chosen is no loss: the canvas itself says it waits.
  const lost = editor.removed.filter(
    ({ kind, name }) => kind !== "block" && !(kind === "picture" && name === ""),
  );
  const box = (notice: ReactNode) => (
    <div className="border-b border-border px-4 py-3 lg:px-6">{notice}</div>
  );
  if (editor.outOfDate)
    return box(<Reload text={t("pages.editor.outOfDate")} onReload={onReload} />);
  if (editor.saveError !== null)
    return box(
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {t("pages.editor.saveFailed")}{" "}
            {t(
              rule && rule in RULE_TEXT
                ? RULE_TEXT[rule as keyof typeof RULE_TEXT]
                : errorKeyOf(editor.saveError),
            )}
          </span>
          <Button variant="outline" size="sm" onClick={editor.retry}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>,
    );
  if (editor.publish.isError)
    return box(
      <Alert variant="destructive">
        <AlertDescription>
          {t("pages.publish.failed")} {t(errorKeyOf(editor.publish.error))}
        </AlertDescription>
      </Alert>,
    );
  if (run.ended)
    return box(
      <RunEnded workspaceId={workspaceId} run={run} ended={run.ended} touched={editor.touched} />,
    );
  if (lost.length > 0)
    return box(
      <Alert variant="warning">
        <AlertDescription>
          {t("pages.editor.removed", {
            items: lost
              .map(({ name }) => name)
              .filter(Boolean)
              .slice(0, 5)
              .join(", "),
          })}
        </AlertDescription>
      </Alert>,
    );
  return null;
}

/** How the Web designer's run ended, what it took, and the way back to the page it replaced. */
function RunEnded({
  workspaceId,
  run,
  ended,
  touched,
}: {
  workspaceId: string;
  run: PageRunState;
  ended: NonNullable<PageRunState["ended"]>;
  touched: boolean;
}) {
  const { t } = useT();
  const done = ended.status === "done";
  return (
    <Alert variant={done ? "success" : "destructive"}>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span role="status">
          {done
            ? t("pages.designer.done")
            : `${t("pages.designer.failed")} ${t(runErrorKey(ended.error))}`}
          {ended.picturesAsked > 0 &&
            ` ${t("pages.designer.pictures.made", { made: String(ended.pictures), asked: String(ended.picturesAsked) })}`}
          {ended.pictureError &&
            ` ${ended.picturesAsked === 0 ? `${t("pages.designer.pictures.none")} ` : ""}${t(pictureErrorKey(ended.pictureError))}`}
          {ended.credits > 0 &&
            ` ${t("pages.designer.credits", { credits: String(ended.credits) })}`}
          {run.undo.isError &&
            ` ${t("pages.designer.undoFailed")} ${t(errorKeyOf(run.undo.error))}`}
        </span>
        {ended.canUndo && !touched && (
          <Button
            variant="outline"
            size="sm"
            loading={run.undo.isPending}
            onClick={() => run.undo.mutate(ended.id)}
          >
            {t("pages.designer.undo")}
          </Button>
        )}
        {done && <RateOutput workspaceId={workspaceId} kind="page_run" outputId={ended.id} />}
        <Button variant="ghost" size="sm" disabled={run.undo.isPending} onClick={run.dismiss}>
          {t("pages.designer.ok")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** One language's page: its canvas and the panel, or, where nothing is written in it yet, how to start. */
function Workspace(props: {
  workspaceId: string;
  leftBytes: number | null;
  site: StoreSite;
  template: Template;
  editor: PageEditorState;
  onAskDesigner: () => void;
}) {
  const { t } = useT();
  const { editor } = props;
  if (editor.source !== null || !editor.other) return <CanvasArea {...props} />;
  const words = {
    language: t(LANGUAGE_NAME[editor.language]),
    other: t(LANGUAGE_NAME[editor.other]),
  };
  return (
    <div className="m-auto max-w-md space-y-4 p-6 text-center">
      <h2 className="font-display text-lg font-semibold">
        {t("pages.start.title", { language: words.language })}
      </h2>
      <p className="text-muted-foreground">{t("pages.start.body", words)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => editor.startFrom(editor.other)}>
          {t("pages.start.copy", { other: words.other })}
        </Button>
        <Button variant="outline" onClick={() => editor.startFrom(null)}>
          {t("pages.start.empty")}
        </Button>
      </div>
    </div>
  );
}
