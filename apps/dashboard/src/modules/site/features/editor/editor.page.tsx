import { ApiError } from "@orvistra/api-client";
import { RateOutput } from "@/lib/feedback/rate-output";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@orvistra/ui/ui/accordion";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import {
  type FieldGroup,
  fillTargets,
  LANGUAGES,
  type Language,
  pictureSlots,
  videoSlots,
  type PreviewPlace,
  valueAt,
} from "@orvistra/templates";
import { ExternalLink, PenLine } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Controller, useWatch } from "react-hook-form";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import type { SiteFill, StoreSite } from "../../shared/site.service";
import { fieldsOf, problemCount, problemsIn, untranslatedCount, warningsIn } from "./editor.schema";
import { FillDialog } from "./fill.dialog";
import { fillAssets, fillErrorKey, pictureOffer, placeName, proposedByGroup, videoOffer } from "./fill.schema";
import { ListInput } from "./list-input";
import { MenuInput } from "./menu-input";
import { PLACE_LABEL } from "./place-labels";
import { type InputContext, SettingInput } from "./setting-input";
import { useSite, useSiteEditor } from "./use-site-editor";
import { type SiteFillState, useSiteFill } from "./use-site-fill";
import { LANGUAGE_NAME, type Template, templateOf } from "../../shared/template";

interface PageProps {
  workspaceId: string;
  /** The storage the account has left, for a picture uploaded from here; null when it has no limit. */
  leftBytes: number | null;
  /** The way back to the website page. */
  back: (label: string) => ReactNode;
}

/**
 * The site's editor (sites/editor.md): the template's settings, one group open at a time, beside
 * the store's own page in a frame. A change shows there as it is made and is saved behind it;
 * there is no save button. UI only; see use-site-editor.
 */
export function EditorPage(props: PageProps) {
  const { t } = useT();
  const { site, link } = useSite(props.workspaceId);
  // Watched from here, above the editor: the editor starts again when a run has written the site, and the run's end is still told.
  const fill = useSiteFill(props.workspaceId, {
    key: site.data?.template ?? "",
    version: site.data?.version ?? 0,
  });

  if (site.isPending) return <Padded>{<PageLoader label={t("site.editor.loading")} />}</Padded>;
  if (site.isError) {
    // No address yet: nothing to edit, and where to go.
    const notSetUp = site.error instanceof ApiError && site.error.errorCode === "store_not_set_up";
    return (
      <Padded>
        <Alert variant={notSetUp ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {notSetUp
                ? t("site.editor.notSetUp")
                : `${t("site.editor.loadFailed")} ${t(errorKeyOf(site.error))}`}
            </span>
            {notSetUp ? (
              props.back(t("site.editor.back"))
            ) : (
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
      <Padded>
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

/** The page's padding, for the states that are not the editor (the shell gives a flush page none). */
function Padded({ children }: { children: ReactNode }) {
  return <div className="px-6 pt-7 pb-12 lg:px-8">{children}</div>;
}

function OutOfDate({ onReload }: { onReload?: () => void }) {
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
  /** The group open in the form. Picking a page of the preview opens the first group whose settings show there. */
  const [openGroup, setOpenGroup] = useState("");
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
  const values = useWatch({ control: editor.form.control });
  const problems = problemsIn(template, values);
  const warnings = warningsIn(template, values, site.facts, problems);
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
  const twoLanguages = site.facts.languages.length > 1;
  // Off, the Videographer is not asked, so its film is not offered.
  const videosOpen = useFlag("ai_video");
  /** The fill dialog, open for the whole site (null) or for one group. */
  const [asking, setAsking] = useState<{ group: FieldGroup | null; fresh?: boolean } | null>(null);
  // Offered once the last run is known, and not while one is going.
  const mayAsk = fill.known && !fill.running && fill.proposal === null;
  /** Nothing is typed while a run goes, or while a proposal waits: approving it applies over whatever is there. */
  const locked = fill.running || proposal !== null;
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-4 py-3 lg:px-6">
        {back(t("site.editor.back"))}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-semibold">{t("site.editor.title")}</h1>
          <p className="text-[13px] text-muted-foreground">
            {t(site.canEdit ? "site.editor.saving" : "site.editor.readOnly")}
          </p>
        </div>
        {site.canEdit && offered(null).any && (
          <Button
            variant="outline"
            size="sm"
            disabled={!mayAsk}
            onClick={() => setAsking({ group: null, fresh: fill.drafted })}
          >
            <PenLine aria-hidden />
            {t(fill.drafted ? "site.fill.again" : "site.fill.open")}
          </Button>
        )}
        {site.canEdit && twoLanguages && (
          <Tabs
            value={editor.language}
            onValueChange={(value) => editor.setLanguage(value as Language)}
          >
            <TabsList aria-label={t("site.editor.language")}>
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
      </header>

      {/* A proposal waits (sites/fill.md): what it would change, and the two answers. The store shows none of it until Approve. */}
      {proposal && (
        <div className="border-b border-border px-4 py-3 lg:px-6">
          <Alert>
            <AlertDescription className="space-y-3">
              <p>
                <span className="font-semibold text-foreground">{t("site.proposal.title")}</span>{" "}
                {t(showLive ? "site.proposal.bodyLive" : "site.proposal.body")}{" "}
                {proposal.picturesAsked > 0 &&
                  `${t("site.fill.pictures.made", { made: proposal.pictures, asked: proposal.picturesAsked })} `}
                {videosText(proposal, t).map((part) => `${part} `)}
                {t("site.fill.creditsUsed", { credits: proposal.credits })}
              </p>
              <div>
                <p>{t("site.proposal.changes")}</p>
                <ul className="list-disc ps-5">
                  {proposedByGroup(template, proposal.proposed ?? {}, locale).map((group) => (
                    <li key={group.group}>
                      {t("site.proposal.group", {
                        group: group.group,
                        settings: group.settings.join(locale === "ar" ? "، " : ", "),
                      })}
                    </li>
                  ))}
                </ul>
              </div>
              {fill.decideError != null && (
                <p role="alert" className="text-destructive">
                  {t("site.proposal.failed")} {t(errorKeyOf(fill.decideError))}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  loading={fill.deciding === "approve"}
                  disabled={fill.deciding === "discard"}
                  onClick={() => fill.decide("approve")}
                >
                  {t("site.proposal.approve")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={fill.deciding === "discard"}
                  disabled={fill.deciding === "approve"}
                  onClick={() => fill.decide("discard")}
                >
                  {t("site.proposal.discard")}
                </Button>
                <Button size="sm" variant="outline" disabled={fill.deciding !== null} onClick={() => setAsking({ group: template.groups.find((group) => group.key === proposal.group) ?? null, fresh: true })}>
                  {t("site.fill.again")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={showLive}
                  onClick={() => setShowLive((live) => !live)}
                >
                  {t(showLive ? "site.proposal.showProposal" : "site.proposal.showLive")}
                </Button>
                <RateOutput
                  workspaceId={workspaceId}
                  kind="site_fill"
                  outputId={proposal.id}
                  className="ms-auto"
                />
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* Said only when a save fails, above the form and never between the person and what they are editing. */}
      {(editor.outOfDate ||
        editor.saveError !== null ||
        fill.ended !== null ||
        fill.decided !== null) && (
        <div className="border-b border-border px-4 py-3 lg:px-6">
          {editor.outOfDate ? (
            <OutOfDate onReload={onReload} />
          ) : editor.saveError === null && fill.ended ? (
            // How the run this page watched ended: what it wrote is in the form below, or why it wrote nothing.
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
          ) : editor.saveError === null && fill.decided ? (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center gap-3">
                <span>
                  {t(
                    fill.decided === "approve"
                      ? "site.proposal.approved"
                      : "site.proposal.discarded",
                  )}
                </span>
                <Button variant="outline" size="sm" onClick={fill.dismissDecided}>
                  {t("site.fill.dismiss")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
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
          )}
        </div>
      )}

      <div
        className={
          site.canEdit
            ? "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[24rem_minmax(0,1fr)] lg:grid-rows-1"
            : "flex min-h-0 flex-1 flex-col"
        }
      >
        {site.canEdit && (
          // `relative`: labels for screen readers inside stay within this box's scrolling.
          <form
            aria-label={t("site.editor.groups")}
            noValidate
            onSubmit={(event) => event.preventDefault()}
            className="relative overflow-y-auto border-b border-border px-4 lg:border-e lg:border-b-0 lg:px-6"
          >
            {/* A run is writing the site: nothing is typed under it. Over the form, so nothing moves. */}
            {fill.running && (
              <div className="sticky top-0 z-10 -mx-4 flex h-0 justify-center lg:-mx-6">
                <div className="mt-6 h-fit rounded-xl border border-border bg-card px-5 py-4 shadow-sm">
                  <Loader label={t("site.fill.running")} />
                </div>
              </div>
            )}
            {proposal && !fill.running && (
              <div className="sticky top-0 z-10 -mx-4 flex h-0 justify-center lg:-mx-6">
                <p className="mt-6 h-fit max-w-xs rounded-xl border border-border bg-card px-5 py-4 text-center text-sm shadow-sm">
                  {t("site.proposal.locked")}
                </p>
              </div>
            )}
            <div inert={locked} className={locked ? "opacity-40" : undefined}>
              <Accordion
                type="single"
                collapsible
                value={openGroup}
                onValueChange={(key) => {
                  setOpenGroup(key);
                  const page = template.groups.find((group) => group.key === key)?.page;
                  if (page) editor.showPage(page);
                }}
              >
                {template.groups.map((group) => {
                  const count = problemCount(template, group, problems);
                  const toTranslate = untranslatedCount(
                    template,
                    group,
                    values,
                    editor.language,
                    defaultLanguage,
                  );
                  return (
                    <AccordionItem key={group.key} value={group.key}>
                      <AccordionTrigger>
                        <span className="flex flex-1 items-center justify-between gap-3">
                          {group.label[locale]}
                          {count > 0 ? (
                            <Badge variant="bad">{t("site.editor.problems", { count })}</Badge>
                          ) : (
                            toTranslate > 0 && (
                              <Badge variant="warn">
                                {t("site.editor.toTranslate", { count: toTranslate })}
                              </Badge>
                            )
                          )}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-5 pt-1 pb-5">
                        {offered(group.key).any && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={!mayAsk}
                            onClick={() => setAsking({ group })}
                          >
                            <PenLine aria-hidden />
                            {t("site.fill.openGroup")}
                          </Button>
                        )}
                        {fieldsOf(template, group).map((field) => (
                          <Controller
                            key={field.path}
                            control={editor.form.control}
                            name={field.path}
                            render={({ field: bound, fieldState }) =>
                              field.kind === "list" ? (
                                <ListInput
                                  template={template}
                                  field={field}
                                  value={bound.value}
                                  onChange={bound.onChange}
                                  error={fieldState.error}
                                  context={context}
                                />
                              ) : field.kind === "menu" ? (
                                <MenuInput
                                  field={field}
                                  value={bound.value}
                                  onChange={bound.onChange}
                                  context={context}
                                />
                              ) : (
                                <SettingInput
                                  id={`${id}-${field.path}`}
                                  field={field}
                                  value={bound.value}
                                  onChange={bound.onChange}
                                  error={fieldState.error}
                                  warning={
                                    warnings[field.path] ? t(warnings[field.path]!) : undefined
                                  }
                                  context={context}
                                />
                              )
                            }
                          />
                        ))}
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </div>
          </form>
        )}

        <section
          aria-label={t("site.editor.preview.title")}
          className="relative flex min-h-0 flex-col bg-subtle"
        >
          {previewUrl ? (
            <>
              <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                <PlacePicker
                  shown={editor.shownPage}
                  places={editor.places}
                  onPick={(place) => {
                    editor.showPage(place);
                    const group = template.groups.find((item) => item.page === place);
                    if (group) setOpenGroup(group.key);
                  }}
                />
                <Button asChild variant="ghost" size="xs">
                  <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden />
                    {t("site.editor.preview.open")}
                  </a>
                </Button>
              </div>
              {/* The store's real page. It may run its own scripts and nothing more: it cannot move this window. */}
              <iframe
                ref={(frame) => editor.setFrame(frame)}
                src={previewUrl}
                title={t("site.editor.preview.title")}
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                className="min-h-0 w-full flex-1 border-0 bg-white"
              />
            </>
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

/** What became of the template's films, asked of the Videographer apart: how many wait to be made or looked at, and why one was not asked for. */
function videosText(run: SiteFill, t: ReturnType<typeof useT>["t"]): string[] {
  return [
    ...(run.videos.length > 0 ? [t("site.fill.videos.asked", { count: run.videos.length })] : []),
    ...(run.videoError !== null ? [t("site.fill.videos.none"), t(fillErrorKey(run.videoError))] : []),
  ];
}

/**
 * How a run ended, in one line: what the Web designer wrote (or why it wrote nothing), the
 * pictures the Designer made of those asked for (and why fewer), and the credits it all took.
 */
function endedText(run: SiteFill, t: ReturnType<typeof useT>["t"]): string {
  const parts: string[] = [];
  if (run.status !== "done") parts.push(t("site.fill.failed"), t(fillErrorKey(run.error)));
  else if (run.filled > 0) parts.push(t("site.fill.done", { count: run.filled }));
  // Pictures alone were asked for, or the Web designer's part came to nothing: only that is said.
  else if (run.error !== null) parts.push(t("site.fill.doneNothing"), t(fillErrorKey(run.error)));
  if (run.picturesAsked > 0) {
    parts.push(t("site.fill.pictures.made", { made: run.pictures, asked: run.picturesAsked }));
    if (run.pictureError !== null && run.pictureError !== run.error)
      parts.push(t(fillErrorKey(run.pictureError)));
  }
  parts.push(...videosText(run, t));
  if (run.credits > 0) parts.push(t("site.fill.creditsUsed", { credits: run.credits }));
  return parts.join(" ");
}

/**
 * Which page of the store the preview shows, and a way to any other (sites/editor.md, "Every
 * page"): the pages are the ones the preview says it has, as the editor knows no template. A page
 * with no place of its own (a custom page, one reached by a link) shows as "Another page".
 */
function PlacePicker({
  shown,
  places,
  onPick,
}: {
  shown: string | null;
  places: PreviewPlace[];
  onPick: (place: PreviewPlace) => void;
}) {
  const { t } = useT();
  if (places.length === 0) return <span />;
  const current = places.find((place) => place === shown) ?? "";
  return (
    <Select value={current} onValueChange={(value) => onPick(value as PreviewPlace)}>
      <SelectTrigger size="sm" aria-label={t("site.editor.place.label")} className="w-56">
        <SelectValue placeholder={t("site.editor.place.other")} />
      </SelectTrigger>
      <SelectContent>
        {places.map((place) => (
          <SelectItem key={place} value={place}>
            {t(PLACE_LABEL[place])}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
