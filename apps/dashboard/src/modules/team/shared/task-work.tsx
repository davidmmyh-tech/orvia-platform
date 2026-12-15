import { Field, fieldAria, FormError } from "@orvia/ui/app/form-field";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Textarea } from "@orvia/ui/ui/textarea";
import { Link } from "@tanstack/react-router";
import { Check, PenLine } from "lucide-react";
import { useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { RICH_TEXT_CLASS, RichText } from "@/lib/rich-text";
import { CHANGE_NOTE_MAX } from "./change-note.schema";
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
 * note. The same card in a role's window and on a campaign's plan. UI only; see useTaskReview.
 */
export function TaskWorkCard({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const { t, locale } = useT();
  const [asking, setAsking] = useState(false);
  const review = useTaskReview(workspaceId, work.taskId, () => setAsking(false));
  const role = t(`roles.${work.role}.name`);
  const { draft } = work;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });
  const { errors } = review.form.formState;
  const numbers = locale === "ar" ? "، " : ", ";
  const noteId = `change-note-${work.taskId}`;
  const hint = t("team.review.note.hint", { max: String(CHANGE_NOTE_MAX), role });
  return (
    <article aria-label={work.what} className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 dir="auto" className="font-semibold">
            {work.what}
          </h3>
          <p className="text-[13px] text-muted-foreground">
            <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId: work.campaignId }} className="underline underline-offset-2">
              <bdi>{work.campaignTitle}</bdi>
            </Link>
            {draft && ` · ${t("team.work.version", { version: String(draft.version) })} · ${dates.format(new Date(draft.createdAt))}`}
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
          <span className="font-semibold">{t("team.review.asked")}</span> <span dir="auto">{work.changeNote}</span>
        </p>
      )}
      {draft ? (
        <>
          {draft.pictures.length > 0 && (
            <ul aria-label={t("team.work.pictures", { count: String(draft.pictures.length) })} className="flex flex-wrap gap-3">
              {draft.pictures.map((picture, index) => {
                const posts = picture.forPosts.join(numbers);
                const forPosts = picture.forPosts.length === 0 ? null : t(picture.forPosts.length === 1 ? "team.work.picture.post" : "team.work.picture.posts", { posts });
                return (
                  <li key={index} className="w-40 space-y-1">
                    <PictureTile workspaceId={workspaceId} fileId={picture.fileId} name={t("team.work.picture", { n: String(index + 1), what: work.what })} className={PICTURE_SHAPE[picture.format]} />
                    <p className="text-[13px] text-muted-foreground">{[forPosts, t(`team.work.format.${picture.format}`)].filter(Boolean).join(" · ")}</p>
                  </li>
                );
              })}
            </ul>
          )}
          <div dir="auto" className={RICH_TEXT_CLASS}>
            {draft.pictures.length > 0 && <p className="text-[13px] font-medium text-muted-foreground">{t("team.work.madeFrom")}</p>}
            <RichText>{draft.text}</RichText>
          </div>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">{t(`team.work.noDraft.${work.status === "waiting" ? "waiting" : work.status === "failed" ? "failed" : "soon"}`, { role })}</p>
      )}
      {work.status === "in_review" && (
        <div className="space-y-3 border-t pt-3">
          {review.error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${review.error}` as never)}</AlertDescription>
            </Alert>
          )}
          {asking ? (
            <form className="space-y-3" onSubmit={review.submit} noValidate>
              <FormError error={errors.root} />
              <Field id={noteId} label={t("team.review.note")} hint={hint} error={errors.note}>
                <Textarea {...fieldAria(noteId, { hint, error: errors.note })} rows={3} dir="auto" maxLength={CHANGE_NOTE_MAX} {...review.form.register("note")} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" loading={review.asking}>
                  {t("team.review.send")}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={review.asking} onClick={() => setAsking(false)}>
                  {t("team.review.cancel")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" loading={review.approving} aria-label={t("team.review.approve.named", { task: work.what })} onClick={review.approve}>
                <Check aria-hidden />
                {t("team.review.approve")}
              </Button>
              <Button variant="outline" size="sm" disabled={review.approving} aria-label={t("team.review.changes.named", { task: work.what })} onClick={() => setAsking(true)}>
                <PenLine aria-hidden />
                {t("team.review.changes")}
              </Button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
