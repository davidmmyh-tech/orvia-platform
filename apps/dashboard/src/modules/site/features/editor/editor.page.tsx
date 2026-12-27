import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  type FieldGroup,
  fillTargets,
  pictureSlots,
  valueAt,
  videoSlots,
} from "@orvistra/templates";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import type { StoreSite } from "../../shared/site.service";
import { type Template, templateOf } from "../../shared/template";
import { EditorHeader } from "./editor-header";
import { EditorNotices, OutOfDate } from "./editor-notices";
import { FillDialog } from "./fill.dialog";
import { fillAssets, pictureOffer, placeName, videoOffer } from "./fill.schema";
import { ProposalNotice } from "./proposal-notice";
import type { InputContext } from "./setting-input";
import { SettingsPanel } from "./settings-panel";
import { useSite, useSiteEditor } from "./use-site-editor";
import { type SiteFillState, useSiteFill } from "./use-site-fill";

interface PageProps {
  workspaceId: string;
  /** The storage the account has left, for a picture uploaded from here; null when it has no limit. */
  leftBytes: number | null;
  /** The way back to the website page. `compact`: an icon with its name on hover, for the editor's bar. */
  back: (label: string, compact?: boolean) => ReactNode;
}

/**
 * The site's editor (sites/editor.md), alone on the screen: the template's settings, one group at
 * a time in a panel that can be hidden, beside the store's own page in a frame. A change shows there as it is made and is saved behind it;
 * there is no save button. UI only; see use-site-editor.
 */
export function EditorPage(props: PageProps) {
  const { t } = useT();
  const { site, link } = useSite(props.workspaceId);
  const back = props.back(t("site.editor.back"));
  // Watched from here, above the editor: the editor starts again when a run has written the site, and the run's end is still told.
  const fill = useSiteFill(props.workspaceId, {
    key: site.data?.template ?? "",
    version: site.data?.version ?? 0,
  });

  if (site.isPending) return (
      <Padded back={back}>
        <PageLoader label={t("site.editor.loading")} />
      </Padded>
    );
  if (site.isError) {
    // No address yet: nothing to edit, and where to go.
    const notSetUp = site.error instanceof ApiError && site.error.errorCode === "store_not_set_up";
    return (
      <Padded back={back}>
        <Alert variant={notSetUp ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {notSetUp
                ? t("site.editor.notSetUp")
                : `${t("site.editor.loadFailed")} ${t(errorKeyOf(site.error))}`}
            </span>
            {!notSetUp && (
              <Button variant="outline" size="sm" onClick={() => site.refetch()}>
                {t("common.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </Padded>
    );
  }
  const template = templateOf(site.data);
  // A template or a version newer than this page: the page is what is old.
  if (!template)
    return (
      <Padded back={back}>
        <OutOfDate />
      </Padded>
    );
  // A site read again starts a new editor: nothing typed into the old one is carried over a reload.
  return (
    <Editor
      key={site.dataUpdatedAt}
      {...props}
      site={site.data}
      template={template}
      fill={fill}
      previewUrl={link.data}
      preview={link}
      onReload={() => void site.refetch()}
    />
  );
}

/** The states that are not the editor: the way back first, as the screen has no menu, and the padding the shell gives a flush page none of. */
function Padded({ back, children }: { back: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-6 overflow-y-auto px-6 pt-4 pb-12 lg:px-8">
      {back}
      {children}
    </div>
  );
}

function Editor({
  workspaceId,
  leftBytes,
  back,
  site,
  template,
  fill,
  previewUrl,
  preview,
  onReload,
}: PageProps & {
  site: StoreSite;
  template: Template;
  fill: SiteFillState;
  previewUrl: string | undefined;
  preview: { isPending: boolean; isError: boolean; refetch: () => unknown };
  onReload: () => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  /** An open proposal, for those who decide on it. The preview shows the site with it, or the store as it is. */
  const proposal = site.canEdit ? fill.proposal : null;
  const [showLive, setShowLive] = useState(false);
  /** The group shown in the panel, or its list (null). Picking a page of the preview opens the first group whose settings show there. */
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  /** The settings, shown or hidden to look at the store alone. Always shown when the editor opens. */
  const [panelOpen, setPanelOpen] = useState(true);
  const editor = useSiteEditor(
    workspaceId,
    site,
    template,
    previewUrl,
    proposal && !showLive ? proposal.proposed : null,
  );
  // A film that is no longer waited for is in its place: the form takes it.
  const waited = useRef(fill.waitingVideos);
  const { take } = editor;
  useEffect(() => {
    const arrived = waited.current.filter((was) => !fill.waitingVideos.some((video) => video.taskId === was.taskId));
    waited.current = fill.waitingVideos;
    // Not read: the site says it the next time it is opened.
    if (arrived.length > 0) void take(arrived.map((video) => video.path)).catch(() => undefined);
  }, [fill.waitingVideos, take]);
  const { defaultLanguage, channels } = site.facts;
  const context: InputContext = {
    workspaceId,
    template: template.key,
    language: editor.language,
    defaultLanguage,
    channels,
    fontChoices: site.fontChoices,
    leftBytes,
    commit: editor.commit,
    hold: editor.hold,
  };
  // Off, the Videographer is not asked, so its film is not offered.
  const videosOpen = useFlag("ai_video");
  /** The fill dialog, open for the whole site (null) or for one group. */
  const [asking, setAsking] = useState<{ group: FieldGroup | null; fresh?: boolean } | null>(null);
  // Offered once the last run is known, and not while one is going.
  const mayAsk = fill.known && !fill.running && fill.proposal === null;
  /** What the Web designer could write in a group (or the whole site), and what the Designer could be asked for there. */
  const offered = (group: string | null, fresh = false) => {
    const has = (path: string) => Boolean(valueAt(editor.form.getValues(), path));
    const pictureSpots = pictureSlots(template, group ?? undefined);
    // One that is on its way is not asked for again.
    const videoSpots = videosOpen ? videoSlots(template, group ?? undefined).filter((slot) => !fill.waitingVideos.some((video) => video.path === slot.path)) : [];
    const texts = fillTargets(template, group ?? undefined).length;
    const pictures = pictureOffer(pictureSpots, has, group, fresh);
    const videos = videoOffer(videoSpots, has, group, fresh);
    return {
      any: texts > 0 || pictures !== null || videos !== null,
      pictures,
      videos,
      assets: fillAssets(template, { texts, pictures: pictureSpots, videos: videoSpots }, has, group, locale, fresh),
    };
  };

  /** The group a proposal was asked for alone, to ask for it again. */
  const proposedGroup = template.groups.find((group) => group.key === proposal?.group) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorHeader
        back={back(t("site.editor.back"), true)}
        panel={
          site.canEdit
            ? { id: `${id}-settings`, open: panelOpen, onToggle: () => setPanelOpen((on) => !on) }
            : null
        }
        shownPage={editor.shownPage}
        places={previewUrl ? editor.places : []}
        onPlace={(place) => {
          editor.showPage(place);
          const group = template.groups.find((item) => item.page === place);
          if (group) setOpenGroup(group.key);
        }}
        previewUrl={previewUrl}
      />
      <EditorNotices workspaceId={workspaceId} editor={editor} fill={fill} onReload={onReload} />
      <div className="flex min-h-0 flex-1">
        {site.canEdit && (
          <SettingsPanel
            id={`${id}-settings`}
            hidden={!panelOpen}
            site={site}
            template={template}
            control={editor.form.control}
            context={context}
            onLanguage={editor.setLanguage}
            openGroup={openGroup}
            onOpenGroup={(key) => {
              setOpenGroup(key);
              const page = template.groups.find((group) => group.key === key)?.page;
              if (page) editor.showPage(page);
            }}
            running={fill.running}
            proposal={
              proposal && (
                <ProposalNotice
                  workspaceId={workspaceId}
                  template={template}
                  proposal={proposal}
                  fill={fill}
                  showLive={showLive}
                  onShowLive={setShowLive}
                  onAgain={() => setAsking({ group: proposedGroup, fresh: true })}
                />
              )
            }
            draft={
              offered(null).any
                ? {
                    label: t(fill.drafted ? "site.fill.again" : "site.fill.open"),
                    onAsk: () => setAsking({ group: null, fresh: fill.drafted }),
                  }
                : null
            }
            mayDraft={mayAsk}
            onDraftGroup={(group) => (offered(group.key).any ? () => setAsking({ group }) : null)}
          />
        )}
        <section
          aria-label={t("site.editor.preview.title")}
          // On a small screen the settings and the store take turns. The frame stays, so it is never loaded again.
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col bg-subtle p-2 lg:p-4",
            site.canEdit && panelOpen && "max-lg:hidden",
          )}
        >
          {previewUrl ? (
            // The store's real page. It may run its own scripts and nothing more: it cannot move this window.
            <iframe
              ref={(frame) => editor.setFrame(frame)}
              src={previewUrl}
              title={t("site.editor.preview.title")}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              className="min-h-0 w-full flex-1 rounded-2xl border border-border bg-white"
            />
          ) : preview.isError ? (
            <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
              <p>{t("site.editor.preview.failed")}</p>
              <Button variant="outline" size="sm" onClick={() => void preview.refetch()}>
                {t("common.retry")}
              </Button>
            </div>
          ) : (
            <div className="m-auto p-6">
              <Loader label={t("site.editor.preview.loading")} />
            </div>
          )}
        </section>
      </div>
      {asking && (
        <FillDialog
          group={asking.group ? { key: asking.group.key, label: asking.group.label[locale] } : null}
          fresh={asking.fresh ?? false}
          placeName={(path) => placeName(template, path, locale)}
          pictures={offered(asking.group?.key ?? null, asking.fresh).pictures}
          videos={offered(asking.group?.key ?? null, asking.fresh).videos}
          assets={offered(asking.group?.key ?? null, asking.fresh).assets}
          workspaceId={workspaceId}
          leftBytes={leftBytes}
          fill={fill}
          flush={editor.flush}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}
