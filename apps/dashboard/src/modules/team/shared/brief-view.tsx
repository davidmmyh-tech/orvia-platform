import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { isLongBrief, productsShown, soundOf, type Storyboard, type TaskBrief, videoOnOf, type VideoSound } from "./brief";
import { PictureOnView, VideoOnView } from "./on-view";

/**
 * What was decided for a task, read only (plan-and-tasks.md, Briefs): how many posts a Social manager's task writes, the pictures of a Designer's
 * task (what each shows, its products with their photos, its format), a video's storyboard (its shape,
 * whether it loops, its sound, and each scene with what it starts from and what happens in it), a page's
 * kind, purpose and sections; and what is put on a picture or a video after it is made. The same on a plan's line, a chat's card and a draft in review. UI only.
 */
export function BriefView({ workspaceId, brief }: { workspaceId: string; brief: TaskBrief }) {
  const { t, locale } = useT();
  const comma = locale === "ar" ? "، " : ", ";
  return (
    <div className="space-y-2 text-[13px]">
      {brief.posts && <p>{[t("team.brief.posts", { count: String(brief.posts) }), brief.mix && t("team.mix.is", { mix: t(`team.mix.${brief.mix}`) })].filter(Boolean).join(" · ")}</p>}
      {brief.pictures && brief.pictures.length > 0 && (
        <ol aria-label={t("team.brief.pictures")} className="space-y-1.5">
          {brief.pictures.map((picture, index) => {
            const { shown, without } = productsShown(picture.products);
            const drawn = picture.products.filter((product) => product.photos.length > 0);
            return (
              <li key={index} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-muted-foreground">{index + 1}.</span>
                <div className="min-w-0 space-y-1">
                  <p dir="auto">{picture.shows}</p>
                  {(shown.length > 0 || picture.format) && (
                    <p className="text-muted-foreground">{[shown.length > 0 && t(shown.length > 1 ? "team.brief.picture.products" : "team.brief.picture.product", { name: shown.join(comma) }), picture.format && t(`team.work.format.${picture.format}`)].filter(Boolean).join(" · ")}</p>
                  )}
                  {drawn.map((product, at) => (
                    <Tiles key={at} workspaceId={workspaceId} label={drawn.length > 1 && product.name ? t("team.brief.photos.of", { name: product.name }) : t("team.brief.photos")} fileIds={product.photos} name="team.product.photo" />
                  ))}
                  {without.length > 0 && <p className="text-muted-foreground">{t("team.brief.picture.without", { name: without.join(comma) })}</p>}
                  <PictureOnView workspaceId={workspaceId} on={picture.on} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {brief.video && <StoryboardView workspaceId={workspaceId} board={brief.video} />}
      {brief.page && (
        <div className="space-y-1">
          {brief.page.kind && <p>{t("team.pageKind.is", { kind: t(`team.pageKind.${brief.page.kind}`) })}</p>}
          {brief.page.purpose && (
            <p>
              <span className="text-muted-foreground">{t("team.brief.page.purpose")}</span> <span dir="auto">{brief.page.purpose}</span>
            </p>
          )}
          {brief.page.sections.length > 0 && (
            <ol aria-label={t("team.brief.page.sections")} className="space-y-1">
              {brief.page.sections.map((section, index) => (
                <li key={index} className="flex gap-2">
                  <span className="shrink-0 tabular-nums text-muted-foreground">{index + 1}.</span>
                  <span dir="auto">{section}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function Tiles({ workspaceId, label, fileIds, name }: { workspaceId: string; label: string; fileIds: readonly string[]; name: "team.product.photo" | "team.video.picture.n" }) {
  const { t } = useT();
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1.5">
      {fileIds.map((fileId, index) => (
        <li key={fileId}>
          <PictureTile workspaceId={workspaceId} fileId={fileId} name={t(name, { n: String(index + 1) })} className="size-10" />
        </li>
      ))}
    </ul>
  );
}

/** A video's sound as it was decided, read only: its music and its mood, its voiceover with its language and its script, or that the Videographer writes it. */
export function SoundView({ sound }: { sound: VideoSound }) {
  const { t } = useT();
  const { music, voice } = sound;
  const script = voice.script?.trim();
  return (
    <div className="space-y-1 text-[13px]">
      <p>
        <span className="text-muted-foreground">{t("team.sound.view")}</span>{" "}
        {[music.on ? t("team.sound.view.music") : t("team.sound.view.music.off"), voice.on ? t("team.sound.view.voice", { language: t(`team.sound.language.${voice.language ?? "ar"}`) }) : t("team.sound.view.voice.off")].join(" · ")}
      </p>
      {music.on && music.mood?.trim() && (
        <p>
          <span className="text-muted-foreground">{t("team.sound.view.mood")}</span> <span dir="auto">{music.mood}</span>
        </p>
      )}
      {voice.on && (
        <p>
          <span className="text-muted-foreground">{t("team.sound.view.script")}</span> {script ? <span dir="auto" className="whitespace-pre-line">{script}</span> : t("team.sound.view.script.team")}
        </p>
      )}
    </div>
  );
}

/** A video's storyboard, read only: its shape and whether it loops, its sound, then every scene in order. */
export function StoryboardView({ workspaceId, board }: { workspaceId: string; board: Storyboard }) {
  const { t } = useT();
  return (
    <div className="space-y-2 text-[13px]">
      <p className="text-muted-foreground">{[t(`team.video.shape.${board.shape}`), t("team.brief.scenes.count", { count: String(board.scenes.length) }), board.loop && t("team.brief.loop.on"), board.scroll && t("team.brief.film.on")].filter(Boolean).join(" · ")}</p>
      {board.note && <p dir="auto">{board.note}</p>}
      {/* A film a page's scroll plays is silent and carries nothing. */}
      {!board.scroll && (
        <>
          <SoundView sound={soundOf(board)} />
          <VideoOnView workspaceId={workspaceId} on={videoOnOf(board)} />
        </>
      )}
      <ol aria-label={t("team.brief.scenes")} className="space-y-2">
        {board.scenes.map((scene, index) => (
          <li key={index} className="flex gap-2">
            <span className="shrink-0 tabular-nums text-muted-foreground">{index + 1}.</span>
            <div className="min-w-0 flex-1 space-y-1">
              <p>
                <span className="font-medium">{t(scene.kind === "product" ? "team.brief.scene.product" : scene.fileId || !scene.picture ? "team.brief.scene.picture" : "team.brief.scene.designer", { n: String(scene.picture ?? "") })}</span>
                {scene.line ? (
                  <>
                    {": "}
                    <span dir="auto">{scene.line}</span>
                  </>
                ) : null}
              </p>
              {scene.shot && !board.scroll && <p className="text-muted-foreground">{t("team.shot.is", { shot: t(`team.shot.${scene.shot}`) })}</p>}
              <div className="flex flex-wrap items-center gap-1.5">
                {scene.kind === "picture" && scene.fileId && <PictureTile workspaceId={workspaceId} fileId={scene.fileId} name={t("team.video.picture.n", { n: String(index + 1) })} className="size-10" />}
                {scene.kind === "product" && (scene.photos ?? []).map((fileId, at) => <PictureTile key={fileId} workspaceId={workspaceId} fileId={fileId} name={t("team.product.photo", { n: String(at + 1) })} className="size-10" />)}
                {scene.kind === "product" && scene.example && (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    {t("team.brief.scene.example")}
                    <PictureTile workspaceId={workspaceId} fileId={scene.example} name={t("team.video.example.one")} className="size-10" />
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * What a draft was made to, where it is reviewed (plan-and-tasks.md, Reviewing a draft): the
 * campaign's direction and what was decided for the task, open when short and closed under its
 * heading when long. Nothing when neither was decided. UI only.
 */
export function DecidedBrief({ workspaceId, direction, brief }: { workspaceId: string; direction: string | null; brief: TaskBrief | null }) {
  const { t } = useT();
  const id = useId();
  const [open, setOpen] = useState(() => !isLongBrief(direction, brief));
  if (!direction && !brief) return null;
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-lg bg-subtle px-3 py-2">
      <button type="button" id={`${id}-title`} aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 text-start text-[13px] font-semibold outline-none focus-visible:underline">
        {t("team.brief.title")}
        <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={`${id}-body`} hidden={!open} className="space-y-2 pt-2">
        {direction && (
          <p className="text-[13px]">
            <span className="text-muted-foreground">{t("team.brief.direction")}</span> <span dir="auto" className="whitespace-pre-line">{direction}</span>
          </p>
        )}
        {brief && <BriefView workspaceId={workspaceId} brief={brief} />}
      </div>
    </section>
  );
}
