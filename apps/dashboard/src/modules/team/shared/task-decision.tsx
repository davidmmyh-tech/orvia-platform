import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Check, PenLine, RefreshCw, Trash2, Volume2 } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { PausedWay } from "@/lib/flow/paused-way";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { ReviewChanging, ReviewWaits } from "@/lib/review/review-card";
import { useReviewHold } from "@/lib/review/review-place";
import { briefOf } from "./brief";
import { CHANGE_NOTE_MAX } from "./change-note.schema";
import { ChangeSoundDialog } from "./change-sound.dialog";
import { isDirect, isPaused, taskTitleKey } from "./task-rules";
import type { TaskWork } from "./task.service";
import type { TaskReview } from "./use-task-review";

/** What the note being written is about: the whole draft, another preview of a model, or one picture of the set (its place, from 1). */
export type Asking = "all" | "again" | number | null;

/**
 * What a person can do with a task (plan-and-tasks.md, Reviewing a draft): a draft in review is
 * approved, or sent back with a note; work asked for directly is kept or discarded; what failed or
 * is paused is run again, with the way to end what it waits for. The same on a task's card and in
 * the chat, which adds what approving does (`effect`) and what changes cost (`cost`), leaves
 * out approving for who may not (`mayApprove`, the API's answer), and holds a draft that what was
 * said after it may change (review-place.ts). UI only; see useTaskReview.
 */
export function TaskDecision({ workspaceId, work, review, asking, setAsking, effect, cost, mayApprove = true }: { workspaceId: string; work: TaskWork; review: TaskReview; asking: Asking; setAsking: (next: Asking) => void; effect?: ReactNode; cost?: ReactNode; mayApprove?: boolean }) {
  const { t } = useT();
  const noteId = useId();
  /** The window that changes a video's sound alone is open. */
  const [sounding, setSounding] = useState(false);
  const { draft } = work;
  const { errors } = review.form.formState;
  const role = t(`roles.${work.role}.name`);
  const named = taskTitleKey(work);
  const title = named ? t(named) : saidDates(work.what);
  const brief = briefOf(work.brief);
  /** Asked of a role directly, outside any campaign: kept or discarded by the person. A campaign's video has `make` too, and is a task of its plan. */
  const direct = isDirect(work);
  const model = work.make === "model3d";
  const video = work.make === "video";
  const several = (draft?.pictures.length ?? 0) > 1;
  const preview = model && draft?.preview === true;
  /** Shots and a full model asked for directly are kept; a video is approved wherever it was asked, as every draft a person looks at. */
  const keeps = direct && !video;
  /** Failed, or paused with its reason: it can be run again now, a campaign's task as well as work asked for directly. */
  const retryable = work.status === "failed" || isPaused(work);
  const busy = review.busy;
  const hold = useReviewHold(work.taskId, work.campaignId);
  const changesHint = video ? t("team.video.changes.hint", { max: String(CHANGE_NOTE_MAX) }) : t(cost ? "team.review.note.hint.costed" : "team.review.note.hint", { max: String(CHANGE_NOTE_MAX), role });
  const discard = (
    <Button variant="ghost" size="sm" loading={review.acting === "discard"} disabled={busy} aria-label={t("team.product.discard.named", { task: title })} onClick={() => review.act("discard")}>
      <Trash2 aria-hidden />
      {t("team.product.discard")}
    </Button>
  );
  return (
    <>
      {/* Failed or paused: run it again here, as on its plan. Work asked for directly that is not in review can also be dropped. */}
      {(direct || retryable) && work.status !== "in_review" && work.status !== "approved" && work.status !== "cancelled" && (
        <div className="space-y-3 border-t pt-3">
          {review.error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${review.error}` as never)}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            {retryable && (
              <Button variant="outline" size="sm" loading={review.acting === "retry"} disabled={busy} aria-label={t("team.task.retry.named", { task: title })} onClick={() => review.act("retry")}>
                <RefreshCw aria-hidden />
                {t("team.task.retry")}
              </Button>
            )}
            {/* Paused for credits, a plan or the brief: the way to end it, for who may. */}
            {isPaused(work) && <PausedWay workspaceId={workspaceId} reason={work.error} />}
            {direct && discard}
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
              {cost}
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
              <Field id={noteId} label={asking === "all" ? t("team.review.note") : t("team.review.note.picture", { n: String(asking) })} hint={asking === "all" ? changesHint : t("team.review.note.picture.hint", { max: String(CHANGE_NOTE_MAX) })} error={errors.note}>
                <Textarea {...fieldAria(noteId, { hint: changesHint, error: errors.note })} rows={3} dir="auto" maxLength={CHANGE_NOTE_MAX} {...review.form.register("note")} />
              </Field>
              {cost}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" loading={review.asking}>
                  {t("team.review.send")}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={review.asking} onClick={() => setAsking(null)}>
                  {t("team.review.cancel")}
                </Button>
              </div>
            </form>
          ) : hold?.why === "changing" ? (
            <ReviewChanging by={hold.by} />
          ) : (
            <>
            {/* What approving does, where the place says it: the last thing read before deciding. */}
            {effect}
            <div className="flex flex-wrap gap-2">
              {mayApprove && (
              <Button size="sm" loading={review.approving} disabled={busy || hold !== null} aria-label={t(preview ? "team.product.full.named" : keeps ? "team.product.keep.named" : "team.review.approve.named", { task: title })} onClick={review.approve}>
                <Check aria-hidden />
                {t(preview ? "team.product.full" : keeps ? "team.product.keep" : "team.review.approve")}
              </Button>
              )}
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
              {/* A video's sound alone: made again on the video as it is, while the video without it is still kept. */}
              {video && work.soundChangeable && brief?.video && (
                <Button variant="outline" size="sm" disabled={busy} aria-label={t("team.sound.change.named", { task: title })} onClick={() => setSounding(true)}>
                  <Volume2 aria-hidden />
                  {t("team.sound.change")}
                </Button>
              )}
              {direct && discard}
              {mayApprove && <ReviewWaits hold={hold} />}
            </div>
            </>
          )}
        </div>
      )}
      {sounding && brief?.video && <ChangeSoundDialog workspaceId={workspaceId} taskId={work.taskId} board={brief.video} onClose={() => setSounding(false)} />}
    </>
  );
}
