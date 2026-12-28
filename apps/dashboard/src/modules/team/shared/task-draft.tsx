import { formatNumber } from "@orvistra/content";
import { RateOutput } from "@/lib/feedback/rate-output";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { PenLine } from "lucide-react";
import { useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { PictureTile } from "@/lib/files/picture-tile";
import { PictureViewerDialog } from "@/lib/files/picture-viewer.dialog";
import { ModelPanel } from "@/lib/model/model-panel";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { briefOf } from "./brief";
import { DraftPosts } from "./draft-posts";
import { DraftText } from "./draft-text";
import { DraftVideo } from "./draft-video";
import { DraftSoundFacts } from "./draft-sound";
import { LeftOffNote } from "./on-view";
import { clipLines, sceneLines } from "./clip-lines";
import { AfterApproval } from "./task-next";
import { isDirect, taskTitleKey } from "./task-rules";
import type { TaskWork } from "./task.service";

/** A picture's tile in its own shape, all the same width. */
const PICTURE_SHAPE: Record<NonNullable<TaskWork["draft"]>["pictures"][number]["format"], string> = {
  square: "w-40 aspect-square",
  portrait: "w-40 aspect-[4/5]",
  tall: "w-40 aspect-[9/16]",
  wide: "w-40 aspect-[16/9]",
};

/**
 * What the team made for a task, as it is (plan-and-tasks.md, Reviewing a draft): a 3D model on its
 * stage, a video in its shape with its lines, a set of pictures that opens large, posts as posts, a
 * page's words; then what happens next once approved, what it used, and rating it. The same on a
 * task's card and in the chat. `onRedo`: asks for one picture of a set again (its place, from 1),
 * where that is offered. `effectTold`: what approving does is said beside the buttons, so the draft
 * does not say it as well. Says why there is nothing yet when there is no draft. UI only.
 */
export function TaskDraft({ workspaceId, work, busy = false, effectTold = false, onRedo }: { workspaceId: string; work: TaskWork; busy?: boolean; effectTold?: boolean; onRedo?: (picture: number) => void }) {
  const { t, locale } = useT();
  /** Which picture of the set is open large, from 0. */
  const [viewing, setViewing] = useState<number | null>(null);
  const { draft } = work;
  const role = t(`roles.${work.role}.name`);
  const direct = isDirect(work);
  const numbers = locale === "ar" ? "، " : ", ";
  if (!draft)
    return <p className="text-[13px] text-muted-foreground">{t(direct && work.status === "failed" ? "team.product.noDraft.failed" : `team.work.noDraft.${work.status === "waiting" ? "waiting" : work.status === "failed" ? "failed" : "soon"}`, { role })}</p>;
  const named = taskTitleKey(work);
  const title = named ? t(named) : saidDates(work.what);
  /** A set: one picture of it can be made again alone. */
  const several = draft.pictures.length > 1;
  const model = work.make === "model3d";
  const video = work.make === "video";
  /** A video's draft read into its lines; none when it was not written under clip headings. */
  const clips = video ? clipLines(draft.text) : [];
  /** A storyboard with a product scene: its draft is written scene by scene, each with what its opening picture was drawn from. */
  const scene = video && (briefOf(work.brief)?.video?.scenes.some((each) => each.kind === "product") ?? false);
  const scenes = scene ? sceneLines(draft.text) : [];
  const preview = model && draft.preview === true;
  const viewed = draft.pictures.flatMap((picture, index) => (picture.fileId ? [{ fileId: picture.fileId, name: t("team.work.picture", { n: String(index + 1), what: title }) }] : []));
  return (
    <>
      {model &&
        (draft.fileId ? (
          <>
            <ModelPanel url={fileUrl(workspaceId, { id: draft.fileId, hasThumbnail: false }, false)} label={t(preview ? "team.product.model.preview" : "team.product.model.full")} />
            {!effectTold && work.status !== "approved" && <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">{t(preview ? "team.product.note.preview" : "team.product.note.full")}</p>}
          </>
        ) : (
          <p className="text-[13px] text-muted-foreground">{t("team.product.model.gone")}</p>
        ))}
      {video && (
        <>
          <DraftVideo workspaceId={workspaceId} fileId={draft.fileId} shape={work.shape} />
          {draft.sound && <DraftSoundFacts sound={draft.sound} />}
          <LeftOffNote leftOff={draft.leftOff} />
          {clips.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-muted-foreground">{t("team.video.lines")}</p>
              <ol aria-label={t("team.video.lines")} className="space-y-1 text-[13px]">
                {clips.map((clip) => (
                  <li key={clip.n}>
                    <span className="font-semibold">{t("team.video.line", { n: String(clip.n) })}</span> <span dir="auto">{clip.line}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {scenes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-muted-foreground">{t("team.video.scenes.lines")}</p>
              <ol aria-label={t("team.video.scenes.lines")} className="space-y-2 text-[13px]">
                {scenes.map((each) => (
                  <li key={each.n} className="space-y-0.5">
                    <p className="font-semibold">{t("team.video.scene.n", { n: String(each.n) })}</p>
                    {each.still && (
                      <p>
                        <span className="font-medium">{t("team.video.scene.still")}</span> <span dir="auto">{each.still}</span>
                      </p>
                    )}
                    {each.movement && (
                      <p>
                        <span className="font-medium">{t("team.video.scene.movement")}</span> <span dir="auto">{each.movement}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {!effectTold && direct && draft.fileId && work.status === "in_review" && <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">{t("team.video.note.review")}</p>}
        </>
      )}
      {!video && <LeftOffNote leftOff={draft.leftOff} several={several} />}
      {draft.pictures.length > 0 && (
        <ul aria-label={t("team.work.pictures", { count: String(draft.pictures.length) })} className="flex flex-wrap gap-3">
          {draft.pictures.map((picture, index) => {
            const posts = picture.forPosts.join(numbers);
            const forPosts = picture.forPosts.length === 0 ? null : t(picture.forPosts.length === 1 ? "team.work.picture.post" : "team.work.picture.posts", { posts });
            return (
              <li key={index} className="w-40 space-y-1">
                <PictureTile
                  workspaceId={workspaceId}
                  fileId={picture.fileId}
                  name={t("team.work.picture", { n: String(index + 1), what: title })}
                  className={PICTURE_SHAPE[picture.format]}
                  onOpen={() => setViewing(viewed.findIndex((each) => each.fileId === picture.fileId))}
                />
                <p className="text-[13px] text-muted-foreground">{[forPosts, t(`team.work.format.${picture.format}`)].filter(Boolean).join(" · ")}</p>
                {several && <RateOutput workspaceId={workspaceId} kind="draft_picture" outputId={picture.id} />}
                {several && onRedo && work.status === "in_review" && (
                  <Button variant="outline" size="sm" className="w-full" disabled={busy} aria-label={t("team.review.redo.named", { n: String(index + 1) })} onClick={() => onRedo(index + 1)}>
                    <PenLine aria-hidden />
                    {t("team.review.redo")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {/* What is read is shown first and short: a draft of posts as its posts, a set as its pictures; the text behind them is one click away. */}
      {draft.posts.length > 0 && <DraftPosts posts={draft.posts} />}
      {draft.text !== "" && clips.length === 0 && scenes.length === 0 && <DraftText text={draft.text} behind={draft.posts.length > 0 ? t("team.work.asWritten") : draft.pictures.length > 0 ? t("team.work.madeFrom") : undefined} />}
      {/* A landing page: its words are above, and the page itself is the store's, a draft until it is published there. */}
      {draft.pageId && work.status !== "approved" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle px-3 py-2">
          <p className="text-[13px]">{t("team.work.page")}</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId: draft.pageId }}>
              {t("team.work.page.open")}
            </Link>
          </Button>
        </div>
      )}
      {/* Approved: what happens to it next, and the way there. */}
      <AfterApproval workspaceId={workspaceId} work={work} />
      {/* Said after it is made, never estimated before: what this draft used, as charged. */}
      {draft.credits > 0 && <p className="text-[13px] text-muted-foreground">{t("team.work.credits", { count: formatNumber(draft.credits, locale) })}</p>}
      {/* The draft as a whole; each picture of a set is rated on its own as well. */}
      <RateOutput workspaceId={workspaceId} kind="task_draft" outputId={draft.id} />
      <PictureViewerDialog workspaceId={workspaceId} pictures={viewed} at={viewing} onAt={setViewing} />
    </>
  );
}
