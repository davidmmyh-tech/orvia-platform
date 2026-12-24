import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { RateOutput } from "@/lib/feedback/rate-output";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Link } from "@tanstack/react-router";
import { Check, PenLine, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Loader } from "@orvistra/ui/app/loader";
import { fileUrl } from "@/lib/files/files.service";
import { PictureTile } from "@/lib/files/picture-tile";
import { PictureViewerDialog } from "@/lib/files/picture-viewer.dialog";
import { ModelPanel } from "@/lib/model/model-panel";
import { useT } from "@/lib/i18n";
import { CHANGE_NOTE_MAX } from "./change-note.schema";
import { DraftPosts } from "./draft-posts";
import { DraftText } from "./draft-text";
import { isMoving } from "./task-queries";
import type { TaskWork } from "./task.service";
import { useTaskReview } from "./use-task-review";

/** One tone per meaning (design skill, Status tones): the same wherever a task's status shows. */
export const TASK_TONE: Record<TaskWork["status"], "info" | "ok" | "warn" | "bad" | "off"> = {
  queued: "info",
  waiting: "off",
  working: "info",
  in_review: "warn",
  approved: "ok",
  changes_requested: "info",
  failed: "bad",
  cancelled: "off",
};

/** A picture's tile in its own shape, all the same width. */
const PICTURE_SHAPE: Record<NonNullable<TaskWork["draft"]>["pictures"][number]["format"], string> = {
  square: "w-40 aspect-square",
  portrait: "w-40 aspect-[4/5]",
  tall: "w-40 aspect-[9/16]",
  wide: "w-40 aspect-[16/9]",
};

/**
 * One task's work (plan-and-tasks.md, Reviewing a draft): what was asked, where it is, its latest
 * draft (for the Designer, every picture of the set with the posts it is for), and for a draft in review the two decisions: approve it, or ask for changes with a
 * note. The same card in a role's window and on a campaign's plan. Work asked of the Product
 * designer (team-roles.md, The Product designer) has no campaign: its card names what was asked,
 * shows the product's photos, and a 3D model on its stage; a model's preview is approved into
 * the full model, the full model and shots are kept, and any of it can be discarded. A set of
 * pictures opens large, one at a time. UI only; see useTaskReview.
 */
export function TaskWorkCard({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const { t, locale } = useT();
  /** What the note being written is about: the whole draft, or one picture of the set (its place, from 1). */
  const [asking, setAsking] = useState<"all" | "again" | number | null>(null);
  const review = useTaskReview(workspaceId, work.taskId, () => setAsking(null));
  const role = t(`roles.${work.role}.name`);
  const { draft } = work;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });
  const { errors } = review.form.formState;
  const numbers = locale === "ar" ? "، " : ", ";
  /** A set: one picture of it can be made again alone. */
  const several = (draft?.pictures.length ?? 0) > 1;
  const noteId = `change-note-${work.taskId}`;
  const hint = t("team.review.note.hint", { max: String(CHANGE_NOTE_MAX), role });
  /** Which picture of the set is open large, from 0. */
  const [viewing, setViewing] = useState<number | null>(null);
  /** Asked of the Product designer directly: named by what it makes, with the person's note under it. */
  const title = work.make ? t(`team.product.make.${work.make}`) : work.what;
  const model = work.make === "model3d";
  const preview = model && draft?.preview === true;
  /** The preview was approved and the full model is on its way. */
  const makingFull = model && work.full && preview && isMoving(work.status);
  const busy = review.approving || review.asking || review.askingAgain || review.acting !== null;
  const viewed = (draft?.pictures ?? []).flatMap((picture, index) => (picture.fileId ? [{ fileId: picture.fileId, name: t("team.work.picture", { n: String(index + 1), what: title }) }] : []));
  const discard = (
    <Button variant="ghost" size="sm" loading={review.acting === "discard"} disabled={busy} aria-label={t("team.product.discard.named", { task: title })} onClick={() => review.act("discard")}>
      <Trash2 aria-hidden />
      {t("team.product.discard")}
    </Button>
  );
  return (
    <article aria-label={title} className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 dir="auto" className="font-semibold">
            {title}
          </h3>
          {work.make && work.what && (
            <p dir="auto" className="text-sm">
              {work.what}
            </p>
          )}
          <p className="text-[13px] text-muted-foreground">
            {work.campaignId ? (
              <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId: work.campaignId }} className="underline underline-offset-2">
                <bdi>{work.campaignTitle}</bdi>
              </Link>
            ) : (
              t("team.product.asked")
            )}
            {draft && ` · ${t(preview ? "team.product.version.preview" : "team.work.version", { version: String(draft.version) })} · ${dates.format(new Date(draft.createdAt))}`}
          </p>
        </div>
        <Badge variant={TASK_TONE[work.status]}>{t(`team.task.status.${work.status}`)}</Badge>
      </div>
      {work.error && (
        <p role="status" className={work.status === "failed" ? "text-[13px] font-semibold text-error" : "text-[13px] text-muted-foreground"}>
          {t(`team.task.error.${work.error}`)}
        </p>
      )}
      {work.changeNote && (
        <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">
          <span className="font-semibold">{work.changePicture ? t("team.review.asked.picture", { n: String(work.changePicture) }) : t("team.review.asked")}</span> <span dir="auto">{work.changeNote}</span>
        </p>
      )}
      {work.sourceFileIds.length > 0 && (
        <ul aria-label={t("team.product.from", { count: String(work.sourceFileIds.length) })} className="flex flex-wrap items-center gap-2">
          {work.sourceFileIds.map((fileId, index) => (
            <li key={fileId}>
              <PictureTile workspaceId={workspaceId} fileId={fileId} name={t("team.product.photo", { n: String(index + 1) })} className="size-12" />
            </li>
          ))}
        </ul>
      )}
      {work.cleanFileIds.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-muted-foreground">{t("team.product.clean")}</p>
          <ul aria-label={t("team.product.clean")} className="flex flex-wrap items-center gap-2">
            {work.cleanFileIds.map((fileId, index) => (
              <li key={fileId}>
                <PictureTile workspaceId={workspaceId} fileId={fileId} name={t("team.product.clean.n", { n: String(index + 1) })} className="size-20" />
              </li>
            ))}
          </ul>
        </div>
      )}
      {makingFull && <Loader inline label={t("team.product.makingFull")} />}
      {draft ? (
        <>
          {model &&
            (draft.fileId ? (
              <>
                <ModelPanel url={fileUrl(workspaceId, { id: draft.fileId, hasThumbnail: false }, false)} label={t(preview ? "team.product.model.preview" : "team.product.model.full")} />
                <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">{t(preview ? "team.product.note.preview" : work.status === "approved" ? "team.product.note.kept" : "team.product.note.full")}</p>
              </>
            ) : (
              <p className="text-[13px] text-muted-foreground">{t("team.product.model.gone")}</p>
            ))}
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
                    {several && work.status === "in_review" && (
                      <Button variant="outline" size="sm" className="w-full" disabled={busy} aria-label={t("team.review.redo.named", { n: String(index + 1) })} onClick={() => setAsking(index + 1)}>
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
          {draft.text !== "" && <DraftText text={draft.text} behind={draft.posts.length > 0 ? t("team.work.asWritten") : draft.pictures.length > 0 ? t("team.work.madeFrom") : undefined} />}
          {/* A landing page: its words are above, and the page itself is the store's, a draft until it is published there. */}
          {draft.pageId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle px-3 py-2">
              <p className="text-[13px]">{t("team.work.page")}</p>
              <Button asChild variant="outline" size="sm">
                <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId: draft.pageId }}>
                  {t("team.work.page.open")}
                </Link>
              </Button>
            </div>
          )}
          {work.make === "shots" && work.status === "approved" && <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">{t("team.product.note.kept")}</p>}
          {/* The draft as a whole; each picture of a set is rated on its own as well. */}
          <RateOutput workspaceId={workspaceId} kind="task_draft" outputId={draft.id} />
          <PictureViewerDialog workspaceId={workspaceId} pictures={viewed} at={viewing} onAt={setViewing} />
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">{t(work.make && work.status === "failed" ? "team.product.noDraft.failed" : `team.work.noDraft.${work.status === "waiting" ? "waiting" : work.status === "failed" ? "failed" : "soon"}`, { role })}</p>
      )}
      {/* Work asked for directly that is not in review: run a failed one again, or drop it. */}
      {work.make && work.status !== "in_review" && work.status !== "approved" && work.status !== "cancelled" && (
        <div className="space-y-3 border-t pt-3">
          {review.error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${review.error}` as never)}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            {(work.status === "failed" || (work.status === "queued" && work.error !== null)) && (
              <Button variant="outline" size="sm" loading={review.acting === "retry"} disabled={busy} aria-label={t("team.task.retry.named", { task: title })} onClick={() => review.act("retry")}>
                <RefreshCw aria-hidden />
                {t("team.task.retry")}
              </Button>
            )}
            {discard}
          </div>
        </div>
      )}
      {work.status === "in_review" && (
        <div className="space-y-3 border-t pt-3">
          {review.error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${review.error}` as never)}</AlertDescription>
            </Alert>
          )}
          {asking === "again" ? (
            <form className="space-y-3" onSubmit={review.submitAgain} noValidate>
              <FormError error={review.againForm.formState.errors.root} />
              <Field id={noteId} label={t("team.product.again.note")} hint={t("team.product.again.hint", { max: String(CHANGE_NOTE_MAX) })} error={review.againForm.formState.errors.note}>
                <Textarea {...fieldAria(noteId, { hint: t("team.product.again.hint", { max: String(CHANGE_NOTE_MAX) }), error: review.againForm.formState.errors.note })} rows={3} dir="auto" maxLength={CHANGE_NOTE_MAX} placeholder={t("team.product.again.placeholder")} {...review.againForm.register("note")} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" loading={review.askingAgain}>
                  <RefreshCw aria-hidden />
                  {t("team.product.again.send")}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={review.askingAgain} onClick={() => setAsking(null)}>
                  {t("team.review.cancel")}
                </Button>
              </div>
            </form>
          ) : asking !== null ? (
            <form className="space-y-3" onSubmit={review.submit(asking === "all" ? undefined : asking)} noValidate>
              <FormError error={errors.root} />
              <Field id={noteId} label={asking === "all" ? t("team.review.note") : t("team.review.note.picture", { n: String(asking) })} hint={asking === "all" ? hint : t("team.review.note.picture.hint", { max: String(CHANGE_NOTE_MAX) })} error={errors.note}>
                <Textarea {...fieldAria(noteId, { hint, error: errors.note })} rows={3} dir="auto" maxLength={CHANGE_NOTE_MAX} {...review.form.register("note")} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" loading={review.asking}>
                  {t("team.review.send")}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={review.asking} onClick={() => setAsking(null)}>
                  {t("team.review.cancel")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" loading={review.approving} disabled={busy} aria-label={t(preview ? "team.product.full.named" : work.make ? "team.product.keep.named" : "team.review.approve.named", { task: title })} onClick={review.approve}>
                <Check aria-hidden />
                {t(preview ? "team.product.full" : work.make ? "team.product.keep" : "team.review.approve")}
              </Button>
              {preview ? (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setAsking("again")}>
                  <RefreshCw aria-hidden />
                  {t("team.product.again")}
                </Button>
              ) : (
                // A full model is made from the photos alone: there is nothing a note could change.
                !model && (
                  <Button variant="outline" size="sm" disabled={busy} aria-label={t("team.review.changes.named", { task: title })} onClick={() => setAsking("all")}>
                    <PenLine aria-hidden />
                    {t(several ? "team.review.changes.all" : "team.review.changes")}
                  </Button>
                )
              )}
              {work.make && discard}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
