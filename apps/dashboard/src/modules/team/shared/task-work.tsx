import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Loader } from "@orvistra/ui/app/loader";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { briefOf } from "./brief";
import { DecidedBrief } from "./brief-view";
import { type Asking, TaskDecision } from "./task-decision";
import { TaskDraft } from "./task-draft";
import { TaskProblem } from "./task-problem";
import { isMakingFull, namedByMake, taskTitleKey } from "./task-rules";
import { isMoving } from "./task-queries";
import { TaskStatusBadge } from "./task-status";
import type { TaskWork } from "./task.service";
import { useTaskReview } from "./use-task-review";

/**
 * One task's work (plan-and-tasks.md, Reviewing a draft): what was asked, where it is, its latest
 * draft (for the Designer, every picture of the set with the posts it is for), and for a draft in review the two decisions: approve it, or ask for changes with a
 * note. The same card in a role's window and on a campaign's plan. Work asked of the Product
 * designer (team-roles.md, The Product designer) has no campaign: its card names what was asked,
 * shows the product's photos, and a 3D model on its stage; a model's preview is approved into
 * the full model, the full model and shots are kept, and any of it can be discarded. A set of
 * pictures opens large, one at a time. Whatever the role, the card says what the draft was made
 * to: the campaign's direction and what was decided for the task (its brief), closed under its
 * heading when long. A video (videos.md, Review) is played in its shape, with its storyboard in
 * that brief, the line of movement written for each clip, or each scene's description and
 * movement, and the pictures it is made of; one that stopped for a person's face says which pictures; sent back, all of it
 * is made again, while its sound alone (its music, its voiceover and the script it says, shown under the player) can be
 * changed on the video as it is; one asked for in the studio can be discarded, a campaign's cannot. A task that
 * failed or is paused is run again from here, and a paused one is said as paused, with the way to
 * end what it waits for; an approved draft says what happens to it next (AfterApproval).
 * What was made is TaskDraft and what can be done with it TaskDecision, which the chat's card shows too.
 * UI only; see useTaskReview.
 */
export function TaskWorkCard({ workspaceId, work, onApproved }: { workspaceId: string; work: TaskWork; /** Told the task once it is approved here: where a draft is reviewed in the place it was asked for, that place takes it. */ onApproved?: (approved: TaskWork) => void }) {
  const { t, locale } = useT();
  const [asking, setAsking] = useState<Asking>(null);
  const review = useTaskReview(workspaceId, work.taskId, () => setAsking(null), onApproved, work.campaignId);
  const { draft } = work;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });
  /** Work asked for directly is named by what it makes, with the person's note under it. */
  const byMake = namedByMake(work);
  const named = taskTitleKey(work);
  const title = named ? t(named) : saidDates(work.what);
  const video = work.make === "video";
  const brief = briefOf(work.brief);
  const preview = work.make === "model3d" && draft?.preview === true;
  return (
    <article aria-label={title} className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 dir="auto" className="font-semibold">
            {title}
          </h3>
          {byMake && work.what && (
            <p dir="auto" className="text-sm">
              {saidDates(work.what)}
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
        <TaskStatusBadge task={work} />
      </div>
      <TaskProblem work={work} />
      <DecidedBrief workspaceId={workspaceId} direction={work.direction} brief={brief} />
      {/* A video's pictures and photos are in its storyboard, scene by scene; other work shows what it started from. */}
      {work.sourceFileIds.length > 0 && !brief?.video && (
        <ul aria-label={t(video ? "team.video.from" : "team.product.from", { count: String(work.sourceFileIds.length) })} className="flex flex-wrap items-center gap-2">
          {work.sourceFileIds.map((fileId, index) => (
            <li key={fileId}>
              <PictureTile workspaceId={workspaceId} fileId={fileId} name={t(video ? "team.video.picture.n" : "team.product.photo", { n: String(index + 1) })} className="size-12" />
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
      {isMakingFull(work) && isMoving(work.status) && <Loader inline label={t("team.product.makingFull")} />}
      <TaskDraft workspaceId={workspaceId} work={work} busy={review.busy} onRedo={setAsking} />
      <TaskDecision workspaceId={workspaceId} work={work} review={review} asking={asking} setAsking={setAsking} />
    </article>
  );
}
