import { Button } from "@orvistra/ui/ui/button";
import { RadioGroup, RadioGroupItem } from "@orvistra/ui/ui/radio-group";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { ArrowDown, ArrowUp, Box, ImagePlus, Pencil, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { ShotSelect } from "./shot-select";
import { BRIEF_LINE_MAX, hasEndCard, videoOnOf, moved, PICTURE_SCENES_MAX, pictureScenes, PRODUCT_SCENES_MAX, productScenes, SCENE_PHOTOS_MAX, type SceneBrief, secondsOf, soundOf, type Storyboard, STORYBOARD_NOTE_MAX, VIDEO_SHAPE_IDS, type VideoOptions, type VideoShape, withSamePhotos } from "./brief";
import { VideoOnEditor } from "./on-editor";
import { SoundEditor } from "./sound-editor";
import { usePutOnOptions } from "./use-put-on-options";

interface StoryboardEditorProps {
  workspaceId: string;
  value: Storyboard;
  onChange: (next: Storyboard) => void;
  /** Pictures can be added from the workspace's files, with the storage the account has left (null: no limit). Left out where the pictures are those already given (a chat's card): scenes are then changed, moved and removed, not added. */
  library?: { leftBytes: number | null };
  /** In a plan with a Designer's task: a scene can be that task's n-th picture, made before the video starts. */
  designer?: boolean;
  /** The shapes offered, with their sizes, where the place knows them (the studio's options); else the three shapes by name. */
  shapes?: ReadonlyArray<{ id: VideoShape; width: number; height: number }>;
  /** The most photos of the product a scene takes with the image model in use; else the API's most. */
  photosMax?: number;
  /** What a video can be asked with now, for its sound: whether music can be made, the voices, how long a script may be. Left out while it is not known. */
  options?: VideoOptions;
  disabled?: boolean;
}

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
/** A shape's proportions as people know them: 9:16. */
const ratioOf = (width: number, height: number) => {
  const by = divisor(width, height) || 1;
  return `${String(width / by)}:${String(height / by)}`;
};

/**
 * A video's storyboard, edited (videos.md, The storyboard): its scenes as summary rows in the
 * video's order, added, moved, removed and opened one at a time. A scene is a picture brought to
 * life, or the product in a setting, drawn from photos of it with an optional scene example; each
 * may say in a line what happens and have a shot, how it is filmed. Then the video's shape, whether it loops, a note for the
 * whole of it, what is put on it (its logo, an end card), and its sound (light music, on unless it loops; a voiceover, off unless asked). A film a page's scroll plays (`scroll`, asked from a store template's place) has only its moments, one product's photos for all of them, and a note: its shape is the place's, and it has no sound and nothing put on it. The same editor in the video studio, on a plan's line and on a chat's card. Controlled; UI only.
 */
export function StoryboardEditor({ workspaceId, value, onChange, library, designer = false, shapes, photosMax = SCENE_PHOTOS_MAX, options, disabled = false }: StoryboardEditorProps) {
  const { t, locale } = useT();
  const id = useId();
  /** The scene open for editing, by its place. */
  const [open, setOpen] = useState<number | null>(null);
  /** What the file library is open for: new picture scenes, a scene's picture, a scene's photos or its example. */
  const [picking, setPicking] = useState<{ for: "new" } | { for: "picture" | "photos" | "example"; at: number } | null>(null);
  const { scenes } = value;
  const pictureRoom = PICTURE_SCENES_MAX - pictureScenes(value);
  const productRoom = PRODUCT_SCENES_MAX - productScenes(value);
  const setScenes = (next: SceneBrief[]) => onChange({ ...value, scenes: next });
  const film = value.scroll === true;
  const setScene = (at: number, next: SceneBrief) => {
    const changed = scenes.map((scene, index) => (index === at ? next : scene));
    setScenes(film ? withSamePhotos(changed, next.photos) : changed);
  };
  /** The photos of the product a new product scene starts with: those of the last one, the same product. */
  const lastPhotos = [...scenes].reverse().find((scene) => scene.kind === "product")?.photos ?? [];
  const nextDesigner = () => {
    const used = new Set(scenes.map((scene) => scene.picture));
    return Array.from({ length: PICTURE_SCENES_MAX }, (_, index) => index + 1).find((n) => !used.has(n)) ?? 1;
  };
  const sceneName = (scene: SceneBrief, n: string) => t(scene.kind === "product" ? "team.brief.scene.product" : scene.fileId || !scene.picture ? "team.brief.scene.picture" : "team.brief.scene.designer", { n: String(scene.picture ?? "") }) + ` (${n})`;
  const picked = picking && picking.for !== "new" ? scenes[picking.at] : null;
  /** How long its end card adds, by the API's own number; nothing while that is not known, so a script is never offered more room than it has. */
  const endSeconds = usePutOnOptions(workspaceId).data?.endSeconds ?? 0;

  return (
    <div className="space-y-4">
      <section className="space-y-2" aria-labelledby={`${id}-scenes`}>
        <h4 id={`${id}-scenes`} className="text-sm font-medium">
          {t("team.brief.scenes")}
        </h4>
        <p className="text-[13px] text-muted-foreground">{film ? t("team.brief.film.hint") : t("team.brief.scenes.hint", { pictures: String(PICTURE_SCENES_MAX), products: String(PRODUCT_SCENES_MAX) })}</p>
        {scenes.length > 0 && (
          <ol aria-labelledby={`${id}-scenes`} className="space-y-2">
            {scenes.map((scene, index) => {
              const n = String(index + 1);
              const product = scene.kind === "product";
              const photos = scene.photos ?? [];
              return (
                <li key={index} className="space-y-3 rounded-lg border bg-card p-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="w-5 shrink-0 text-center text-[13px] font-semibold tabular-nums text-muted-foreground">
                      {n}
                    </span>
                    {product ? (
                      photos[0] ? (
                        <PictureTile workspaceId={workspaceId} fileId={photos[0]} name={t("team.product.photo", { n: "1" })} className="size-12" />
                      ) : (
                        <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-md border border-dashed text-muted-foreground">
                          <Box className="size-5" />
                        </span>
                      )
                    ) : scene.fileId ? (
                      <PictureTile workspaceId={workspaceId} fileId={scene.fileId} name={t("team.video.picture.n", { n })} className="size-12" />
                    ) : (
                      <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-md border border-dashed text-[13px] font-semibold tabular-nums text-muted-foreground">
                        {scene.picture ?? "?"}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t(product ? "team.brief.scene.product" : scene.fileId || !scene.picture ? "team.brief.scene.picture" : "team.brief.scene.designer", { n: String(scene.picture ?? "") })}</span>
                      <span dir="auto" className="line-clamp-2 text-[13px] text-muted-foreground">
                        {scene.line || t(product ? "team.brief.scene.line.none.product" : "team.brief.scene.line.none")}
                      </span>
                      {scene.shot && !film && <span className="block text-[13px] text-muted-foreground">{t("team.shot.is", { shot: t(`team.shot.${scene.shot}`) })}</span>}
                    </span>
                    {/* The order is the video's: moved with buttons, so it works by keyboard. */}
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === 0} aria-label={t("team.brief.scene.up", { n })} onClick={() => { setScenes(moved(scenes, index, -1)); setOpen(null); }}>
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === scenes.length - 1} aria-label={t("team.brief.scene.down", { n })} onClick={() => { setScenes(moved(scenes, index, 1)); setOpen(null); }}>
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-expanded={open === index} aria-label={t("team.brief.scene.edit", { n })} onClick={() => setOpen(open === index ? null : index)}>
                      <Pencil aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={t("team.brief.scene.remove", { n })} onClick={() => { setScenes(scenes.filter((_, at) => at !== index)); setOpen(null); }}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {open === index && (
                    <div role="group" aria-label={sceneName(scene, n)} className="space-y-3 border-t pt-3">
                      {product ? (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-[13px] font-medium">{t("team.product.photos")}</p>
                            <p className="text-[13px] text-muted-foreground">{t("team.video.product.rule")}</p>
                            {photos.length > 0 && (
                              <ul aria-label={t("team.product.photos.chosen", { count: String(photos.length) })} className="flex flex-wrap gap-2">
                                {photos.map((fileId, at) => (
                                  <li key={fileId}>
                                    <PictureTile workspaceId={workspaceId} fileId={fileId} name={t("team.product.photo", { n: String(at + 1) })} className="size-12" onRemove={photos.length > 1 || library ? () => setScene(index, { ...scene, photos: photos.filter((each) => each !== fileId) }) : undefined} />
                                  </li>
                                ))}
                              </ul>
                            )}
                            {library && (
                              <Button type="button" variant="outline" size="sm" disabled={photos.length >= photosMax} onClick={() => setPicking({ for: "photos", at: index })}>
                                <ImagePlus aria-hidden />
                                {t("team.product.photos.add")}
                              </Button>
                            )}
                            {photos.length === 0 && (
                              <p role="alert" className="text-[13px] font-semibold text-error">
                                {t("team.product.photos.needed")}
                              </p>
                            )}
                          </div>
                          {(library || scene.example) && (
                            <div className="space-y-1.5">
                              <p className="text-[13px] font-medium">{t("team.video.example")}</p>
                              <p className="text-[13px] text-muted-foreground">{t("team.video.example.hint")}</p>
                              {scene.example ? (
                                <div className="flex items-center gap-2">
                                  <PictureTile workspaceId={workspaceId} fileId={scene.example} name={t("team.video.example.one")} className="size-12" />
                                  <Button type="button" variant="outline" size="sm" onClick={() => setScene(index, { ...scene, example: null })}>
                                    <X aria-hidden />
                                    {t("team.video.example.remove")}
                                  </Button>
                                </div>
                              ) : (
                                <Button type="button" variant="outline" size="sm" onClick={() => setPicking({ for: "example", at: index })}>
                                  <ImagePlus aria-hidden />
                                  {t("team.video.example.add")}
                                </Button>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-1.5">
                          <p className="text-[13px] font-medium">{t("team.brief.scene.source")}</p>
                          {designer && (
                            <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-label={t("team.brief.scene.source")} value={scene.fileId ? "file" : `d${String(scene.picture ?? "")}`} onValueChange={(next) => next !== "file" && setScene(index, { ...scene, fileId: null, picture: Number(next.slice(1)) })} className="flex flex-wrap gap-2">
                              {Array.from({ length: PICTURE_SCENES_MAX }, (_, at) => at + 1).map((nth) => (
                                <label key={nth} htmlFor={`${id}-${n}-d${String(nth)}`} className="flex cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] transition-colors hover:bg-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle">
                                  <RadioGroupItem id={`${id}-${n}-d${String(nth)}`} value={`d${String(nth)}`} />
                                  {t("team.brief.scene.designer", { n: String(nth) })}
                                </label>
                              ))}
                              {scene.fileId && (
                                <label htmlFor={`${id}-${n}-file`} className="flex cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle">
                                  <RadioGroupItem id={`${id}-${n}-file`} value="file" />
                                  {t("team.brief.scene.file")}
                                </label>
                              )}
                            </RadioGroup>
                          )}
                          {library && (
                            <Button type="button" variant="outline" size="sm" onClick={() => setPicking({ for: "picture", at: index })}>
                              <ImagePlus aria-hidden />
                              {t(scene.fileId ? "team.brief.scene.change" : "team.brief.scene.choose")}
                            </Button>
                          )}
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <label htmlFor={`${id}-${n}-line`} className="text-[13px] font-medium">
                          {t(product ? "team.brief.scene.line.product" : "team.brief.scene.line")}
                        </label>
                        <Textarea id={`${id}-${n}-line`} rows={2} dir="auto" maxLength={BRIEF_LINE_MAX} disabled={disabled} aria-describedby={`${id}-${n}-line-hint`} placeholder={t(product ? "team.video.scene.placeholder" : "team.video.note.placeholder")} value={scene.line ?? ""} onChange={(event) => setScene(index, { ...scene, line: event.target.value })} />
                        <p id={`${id}-${n}-line-hint`} className="text-[13px] text-muted-foreground">
                          {t(product ? "team.brief.scene.line.product.hint" : "team.brief.scene.line.hint", { max: String(BRIEF_LINE_MAX) })}
                        </p>
                      </div>
                      {!film && <ShotSelect id={`${id}-${n}-shot`} value={scene.shot ?? null} disabled={disabled} onChange={(shot) => setScene(index, { ...scene, shot: shot ?? undefined })} />}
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
        <div className="flex flex-wrap gap-2">
          {library && !film && (
            <Button type="button" variant="outline" size="sm" disabled={disabled || pictureRoom <= 0} onClick={() => setPicking({ for: "new" })}>
              <ImagePlus aria-hidden />
              {t("team.brief.scenes.add.pictures")}
            </Button>
          )}
          {designer && (
            <Button type="button" variant="outline" size="sm" disabled={disabled || pictureRoom <= 0} onClick={() => setScenes([...scenes, { kind: "picture", fileId: null, picture: nextDesigner(), line: "" }])}>
              <ImagePlus aria-hidden />
              {t("team.brief.scenes.add.designer")}
            </Button>
          )}
          {(library || lastPhotos.length > 0) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || productRoom <= 0}
              onClick={() => {
                setScenes([...scenes, { kind: "product", photos: [...lastPhotos], line: "", example: null }]);
                setOpen(scenes.length);
              }}
            >
              <Box aria-hidden />
              {t("team.brief.scenes.add.product")}
            </Button>
          )}
        </div>
        {!library && <p className="text-[13px] text-muted-foreground">{t("team.brief.scenes.sent")}</p>}
      </section>

      {!film && (
      <section className="space-y-2" aria-labelledby={`${id}-shape`}>
        <h4 id={`${id}-shape`} className="text-sm font-medium">
          {t("team.video.shape")}
        </h4>
        <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-labelledby={`${id}-shape`} value={value.shape} disabled={disabled} onValueChange={(next) => onChange({ ...value, shape: next as VideoShape })} className="grid grid-cols-3 gap-2">
          {(shapes ?? VIDEO_SHAPE_IDS.map((shape) => ({ id: shape, width: shape === "wide" ? 16 : shape === "tall" ? 9 : 1, height: shape === "wide" ? 9 : shape === "tall" ? 16 : 1 }))).map((shape) => {
            const shapeId = `${id}-shape-${shape.id}`;
            return (
              <label key={shape.id} htmlFor={shapeId} className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center transition-colors hover:bg-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle">
                {/* The frame, drawn in the shape's own proportions. */}
                <span aria-hidden className="flex size-12 items-center justify-center">
                  <span className="block max-h-full max-w-full rounded-[3px] border-2 border-muted-foreground" style={{ aspectRatio: `${String(shape.width)} / ${String(shape.height)}`, ...(shape.width >= shape.height ? { width: "100%" } : { height: "100%" }) }} />
                </span>
                <span className="text-sm font-medium">{t(`team.video.shape.${shape.id}`)}</span>
                <span className="flex-1 text-[13px] text-muted-foreground">
                  <bdi dir="ltr">{ratioOf(shape.width, shape.height)}</bdi>
                  {shape.id === "tall" && <span className="block">{t("team.video.shape.about.tall")}</span>}
                </span>
                <RadioGroupItem id={shapeId} value={shape.id} />
              </label>
            );
          })}
        </RadioGroup>
      </section>
      )}

      {!film && (
      <div className="flex items-start gap-3">
        <Switch id={`${id}-loop`} checked={value.loop} disabled={disabled} aria-describedby={`${id}-loop-hint`} onCheckedChange={(loop) => onChange({ ...value, loop, sound: { ...soundOf(value), music: { ...soundOf(value).music, on: !loop } }, on: { ...videoOnOf(value), logo: !loop } })} />
        <div className="space-y-0.5">
          <label htmlFor={`${id}-loop`} className="text-sm font-medium">
            {t("team.brief.loop")}
          </label>
          <p id={`${id}-loop-hint`} className="text-[13px] text-muted-foreground">
            {t("team.brief.loop.hint")}
          </p>
        </div>
      </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${id}-note`} className="text-sm font-medium">
          {t("team.brief.note")}
        </label>
        <Textarea id={`${id}-note`} rows={2} dir="auto" maxLength={STORYBOARD_NOTE_MAX} disabled={disabled} aria-describedby={`${id}-note-hint`} value={value.note ?? ""} onChange={(event) => onChange({ ...value, note: event.target.value })} />
        <p id={`${id}-note-hint`} className="text-[13px] text-muted-foreground">
          {t("team.brief.note.hint", { max: String(STORYBOARD_NOTE_MAX) })}
        </p>
      </div>

      {!film && <VideoOnEditor workspaceId={workspaceId} value={videoOnOf(value)} loop={value.loop} onChange={(on) => onChange({ ...value, on })} disabled={disabled} />}

      {!film && <SoundEditor value={soundOf(value)} onChange={(sound) => onChange({ ...value, sound })} options={options?.sound} seconds={secondsOf(value, options, hasEndCard(value) ? endSeconds : 0)} disabled={disabled} />}

      {library && (
        <FileLibraryDialog
          open={picking !== null}
          onOpenChange={(next) => !next && setPicking(null)}
          workspaceId={workspaceId}
          max={!picking ? 1 : picking.for === "new" ? Math.max(pictureRoom, 1) : picking.for === "photos" ? Math.max(photosMax - (picked?.photos ?? []).length, 1) : 1}
          alreadyAdded={picking?.for === "photos" ? (picked?.photos ?? []) : []}
          leftBytes={library.leftBytes}
          onAdd={(added) => {
            if (!picking || added.length === 0) return;
            const ids = added.map((file) => file.id);
            if (picking.for === "new") setScenes([...scenes, ...ids.slice(0, pictureRoom).map((fileId): SceneBrief => ({ kind: "picture", fileId, picture: null, line: "" }))]);
            else if (picked && picking.for === "picture") setScene(picking.at, { ...picked, fileId: ids[0]!, picture: null });
            else if (picked && picking.for === "example") setScene(picking.at, { ...picked, example: ids[0]! });
            else if (picked) setScene(picking.at, { ...picked, photos: [...new Set([...(picked.photos ?? []), ...ids])].slice(0, photosMax) });
          }}
        />
      )}
    </div>
  );
}
