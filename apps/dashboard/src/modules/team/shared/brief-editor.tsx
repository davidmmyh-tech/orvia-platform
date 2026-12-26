import { Button } from "@orvistra/ui/ui/button";
import { RadioGroup, RadioGroupItem } from "@orvistra/ui/ui/radio-group";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { BRIEF_LINE_MAX, BRIEF_PICTURES_MAX, briefPartOf, DESIGN_FORMATS, type DesignFormat, EMPTY_STORYBOARD, moved, PAGE_SECTIONS_MAX, type PageBrief, type PictureBrief, pictureOnToSend, SCENE_PHOTOS_MAX, type TaskBrief } from "./brief";
import { PictureOnEditor } from "./on-editor";
import { StoryboardEditor } from "./storyboard-editor";
import { useVideoOptions } from "./use-video-options";

interface BriefEditorProps {
  workspaceId: string;
  /** Whose task it is: the Designer's pictures, the Videographer's storyboard or the Web designer's page. Another role has nothing to decide here, and the editor draws nothing. */
  role: string;
  value: TaskBrief | null;
  onChange: (next: TaskBrief) => void;
  /** Pictures can be added from the workspace's files; left out where they are those already given (a chat's card). */
  library?: { leftBytes: number | null };
  /** The plan has a Designer's task: a video's scene can be that task's n-th picture. */
  designer?: boolean;
  disabled?: boolean;
}

/**
 * What was decided for a task, edited before it is approved (plan-and-tasks.md, Briefs): lists as
 * summary rows, opened one at a time. The Designer's pictures (what each shows, its format, its
 * photos), the Videographer's storyboard, the Web designer's page (what it is for, its sections in
 * order). What is decided here is what; how it is composed, lit, moved and worded stays the role's.
 * The same editor on a plan's line and on a chat's card. Controlled; UI only.
 */
export function BriefEditor({ workspaceId, role, value, onChange, library, designer, disabled = false }: BriefEditorProps) {
  const part = briefPartOf(role);
  if (part === "pictures") return <PicturesEditor workspaceId={workspaceId} pictures={value?.pictures ?? []} onChange={(pictures) => onChange({ pictures })} library={library} disabled={disabled} />;
  if (part === "video") return <VideoEditor workspaceId={workspaceId} value={value} onChange={onChange} library={library} designer={designer} disabled={disabled} />;
  if (part === "page") return <PageEditor page={value?.page ?? { purpose: "", sections: [] }} onChange={(page) => onChange({ page })} disabled={disabled} />;
  return null;
}

/** A video's storyboard, with what its sound can be asked with now. */
function VideoEditor({ workspaceId, value, onChange, library, designer, disabled }: Omit<BriefEditorProps, "role">) {
  const options = useVideoOptions(workspaceId);
  return <StoryboardEditor workspaceId={workspaceId} value={value?.video ?? EMPTY_STORYBOARD} onChange={(video) => onChange({ video })} library={library} designer={designer} options={options} disabled={disabled} />;
}

function PicturesEditor({ workspaceId, pictures, onChange, library, disabled }: { workspaceId: string; pictures: PictureBrief[]; onChange: (next: PictureBrief[]) => void; library?: { leftBytes: number | null }; disabled: boolean }) {
  const { t, locale } = useT();
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const set = (at: number, next: PictureBrief) => onChange(pictures.map((picture, index) => (index === at ? next : picture)));
  const picked = picking === null ? null : pictures[picking];
  return (
    <section className="space-y-2" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`} className="text-sm font-medium">
        {t("team.brief.pictures")}
      </h4>
      <p className="text-[13px] text-muted-foreground">{t("team.brief.pictures.hint", { max: String(BRIEF_PICTURES_MAX) })}</p>
      {pictures.length > 0 && (
        <ol aria-labelledby={`${id}-title`} className="space-y-2">
          {pictures.map((picture, index) => {
            const n = String(index + 1);
            return (
              <li key={index} className="space-y-3 rounded-lg border bg-card p-2">
                <div className="flex items-center gap-2">
                  <span aria-hidden className="w-5 shrink-0 text-center text-[13px] font-semibold tabular-nums text-muted-foreground">
                    {n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="line-clamp-2 text-sm">
                      {picture.shows || t("team.brief.picture.empty")}
                    </span>
                    {(picture.product || picture.format || picture.photos.length > 0 || pictureOnToSend(picture.on)) && (
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {[picture.product && t("team.brief.picture.product", { name: picture.product }), picture.format && t(`team.work.format.${picture.format}`), picture.photos.length > 0 && t("team.brief.picture.photos", { count: String(picture.photos.length) }), pictureOnToSend(picture.on) && t("team.on.summary", { items: pictureOnToSend(picture.on)!.items.map((item) => t(`team.on.item.${item}`)).join(locale === "ar" ? "، " : ", ") })].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-expanded={open === index} aria-label={t("team.brief.picture.edit", { n })} onClick={() => setOpen(open === index ? null : index)}>
                    <Pencil aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={t("team.brief.picture.remove", { n })} onClick={() => { onChange(pictures.filter((_, at) => at !== index)); setOpen(null); }}>
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                {open === index && (
                  <div role="group" aria-label={t("team.brief.picture.n", { n })} className="space-y-3 border-t pt-3">
                    <div className="space-y-1.5">
                      <label htmlFor={`${id}-${n}-shows`} className="text-[13px] font-medium">
                        {t("team.brief.picture.shows")}
                      </label>
                      <Textarea id={`${id}-${n}-shows`} rows={2} dir="auto" maxLength={BRIEF_LINE_MAX} aria-describedby={`${id}-${n}-shows-hint`} value={picture.shows} onChange={(event) => set(index, { ...picture, shows: event.target.value })} />
                      <p id={`${id}-${n}-shows-hint`} className="text-[13px] text-muted-foreground">
                        {t("team.brief.picture.shows.hint", { max: String(BRIEF_LINE_MAX) })}
                      </p>
                    </div>
                    <fieldset className="space-y-1.5">
                      <legend id={`${id}-${n}-format`} className="text-[13px] font-medium">
                        {t("team.brief.picture.format")}
                      </legend>
                      <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-labelledby={`${id}-${n}-format`} value={picture.format ?? "none"} onValueChange={(next) => set(index, { ...picture, format: next === "none" ? null : (next as DesignFormat) })} className="flex flex-wrap gap-2">
                        {(["none", ...DESIGN_FORMATS] as const).map((format) => (
                          <label key={format} htmlFor={`${id}-${n}-format-${format}`} className="flex cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] transition-colors hover:bg-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle">
                            <RadioGroupItem id={`${id}-${n}-format-${format}`} value={format} />
                            {format === "none" ? t("team.brief.picture.format.none") : t(`team.work.format.${format}`)}
                          </label>
                        ))}
                      </RadioGroup>
                    </fieldset>
                    {(library || picture.photos.length > 0) && (
                      <div className="space-y-1.5">
                        <p className="text-[13px] font-medium">{t("team.brief.photos")}</p>
                        <p className="text-[13px] text-muted-foreground">{t("team.brief.photos.hint")}</p>
                        {picture.photos.length > 0 && (
                          <ul aria-label={t("team.brief.photos")} className="flex flex-wrap gap-2">
                            {picture.photos.map((fileId, at) => (
                              <li key={fileId}>
                                <PictureTile workspaceId={workspaceId} fileId={fileId} name={t("team.product.photo", { n: String(at + 1) })} className="size-12" onRemove={() => set(index, { ...picture, photos: picture.photos.filter((each) => each !== fileId) })} />
                              </li>
                            ))}
                          </ul>
                        )}
                        {library && (
                          <Button type="button" variant="outline" size="sm" disabled={picture.photos.length >= SCENE_PHOTOS_MAX} onClick={() => setPicking(index)}>
                            <ImagePlus aria-hidden />
                            {t("team.product.photos.add")}
                          </Button>
                        )}
                      </div>
                    )}
                    <PictureOnEditor workspaceId={workspaceId} value={picture.on} onChange={(on) => set(index, { ...picture, on })} disabled={disabled} />
                    <Button type="button" variant="outline" size="sm" onClick={() => setOpen(null)}>
                      {t("team.plan.task.done")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || pictures.length >= BRIEF_PICTURES_MAX}
        onClick={() => {
          onChange([...pictures, { shows: "", product: null, photos: [], format: null }]);
          setOpen(pictures.length);
        }}
      >
        <Plus aria-hidden />
        {t("team.brief.pictures.add")}
      </Button>
      {library && (
        <FileLibraryDialog
          open={picking !== null}
          onOpenChange={(next) => !next && setPicking(null)}
          workspaceId={workspaceId}
          max={Math.max(SCENE_PHOTOS_MAX - (picked?.photos.length ?? 0), 1)}
          alreadyAdded={picked?.photos ?? []}
          leftBytes={library.leftBytes}
          onAdd={(added) => picking !== null && picked && set(picking, { ...picked, photos: [...new Set([...picked.photos, ...added.map((file) => file.id)])].slice(0, SCENE_PHOTOS_MAX) })}
        />
      )}
    </section>
  );
}

function PageEditor({ page, onChange, disabled }: { page: PageBrief; onChange: (next: PageBrief) => void; disabled: boolean }) {
  const { t } = useT();
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const { sections } = page;
  const setSections = (next: string[]) => onChange({ ...page, sections: next });
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-purpose`} className="text-sm font-medium">
          {t("team.brief.page.purpose.label")}
        </label>
        <Textarea id={`${id}-purpose`} rows={2} dir="auto" maxLength={BRIEF_LINE_MAX} disabled={disabled} aria-describedby={`${id}-purpose-hint`} value={page.purpose} onChange={(event) => onChange({ ...page, purpose: event.target.value })} />
        <p id={`${id}-purpose-hint`} className="text-[13px] text-muted-foreground">
          {t("team.brief.page.purpose.hint", { max: String(BRIEF_LINE_MAX) })}
        </p>
      </div>
      <section className="space-y-2" aria-labelledby={`${id}-sections`}>
        <h4 id={`${id}-sections`} className="text-sm font-medium">
          {t("team.brief.page.sections")}
        </h4>
        <p className="text-[13px] text-muted-foreground">{t("team.brief.page.sections.hint", { max: String(PAGE_SECTIONS_MAX) })}</p>
        {sections.length > 0 && (
          <ol aria-labelledby={`${id}-sections`} className="space-y-2">
            {sections.map((section, index) => {
              const n = String(index + 1);
              return (
                <li key={index} className="space-y-2 rounded-lg border bg-card p-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="w-5 shrink-0 text-center text-[13px] font-semibold tabular-nums text-muted-foreground">
                      {n}
                    </span>
                    <span dir="auto" className="line-clamp-2 min-w-0 flex-1 text-sm">
                      {section || t("team.brief.page.section.empty")}
                    </span>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === 0} aria-label={t("team.brief.page.section.up", { n })} onClick={() => { setSections(moved(sections, index, -1)); setOpen(null); }}>
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === sections.length - 1} aria-label={t("team.brief.page.section.down", { n })} onClick={() => { setSections(moved(sections, index, 1)); setOpen(null); }}>
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-expanded={open === index} aria-label={t("team.brief.page.section.edit", { n })} onClick={() => setOpen(open === index ? null : index)}>
                      <Pencil aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={t("team.brief.page.section.remove", { n })} onClick={() => { setSections(sections.filter((_, at) => at !== index)); setOpen(null); }}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {open === index && (
                    <div className="space-y-2 border-t pt-2">
                      <Textarea rows={2} dir="auto" maxLength={BRIEF_LINE_MAX} aria-label={t("team.brief.page.section.n", { n })} value={section} onChange={(event) => setSections(sections.map((each, at) => (at === index ? event.target.value : each)))} />
                      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(null)}>
                        {t("team.plan.task.done")}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || sections.length >= PAGE_SECTIONS_MAX}
          onClick={() => {
            setSections([...sections, ""]);
            setOpen(sections.length);
          }}
        >
          <Plus aria-hidden />
          {t("team.brief.page.sections.add")}
        </Button>
      </section>
    </div>
  );
}
