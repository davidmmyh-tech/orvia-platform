import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { CostNote } from "@/lib/flow/cost-note";
import { useWorkspaceAccount } from "@/lib/flow/use-workspace-account";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { ReviewCard, ReviewMaking, ReviewOutdated, type ReviewPhase, ReviewUnread } from "@/lib/review/review-card";
import { isInRow, useReviewFrame } from "@/lib/review/review-frame";
import { useReviewHold } from "@/lib/review/review-place";
import { type Asking, TaskDecision } from "../../shared/task-decision";
import { TaskDraft } from "../../shared/task-draft";
import { TaskProblem } from "../../shared/task-problem";
import { isMoving } from "../../shared/task-queries";
import { isMakingFull, isPaused, studioOf, taskTitleKey } from "../../shared/task-rules";
import { TaskStatusBadge } from "../../shared/task-status";
import type { TaskWork } from "../../shared/task.service";
import { useTaskReview } from "../../shared/use-task-review";
import { ApprovalNote } from "./approval-note";
import { useShownTask, useTaskApproval } from "./use-shown-task";

/**
 * One piece of the team's work as a card in the chat (ai-and-chat.md, Reviewing in the chat):
 * pictures, a video, posts, a 3D model or a campaign's page, in whichever state it is in now. The
 * draft and the answers are the ones of the Tasks page (TaskDraft, TaskDecision), with what
 * approving does and what changes cost beside them, and the way to where the work is. A task
 * another one took the place of says it is outdated, with the way there. Read from
 * the API each time; the card keeps nothing. UI only; see useShownTask and useTaskReview.
 */
export function TaskReviewCard({ workspaceId, taskId }: { workspaceId: string; taskId: string }) {
  const { work, error, retry } = useShownTask(workspaceId, taskId);
  if (!work) return <ReviewUnread workId={taskId} error={error} onRetry={retry} />;
  return <Card workspaceId={workspaceId} work={work} />;
}

const phaseOf = (work: TaskWork): ReviewPhase => (work.status === "in_review" ? "ready" : isMoving(work.status) && !isPaused(work) ? "making" : "settled");

function Card({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const { t } = useT();
  const [asking, setAsking] = useState<Asking>(null);
  const review = useTaskReview(workspaceId, work.taskId, () => setAsking(null), undefined, work.campaignId);
  const approval = useTaskApproval(workspaceId, work.taskId, work.status === "in_review" ? (work.draft?.version ?? null) : null);
  const account = useWorkspaceAccount(workspaceId);
  const named = taskTitleKey(work);
  const title = named ? t(named) : saidDates(work.what);
  const phase = phaseOf(work);
  const hold = useReviewHold(work.taskId, work.campaignId);
  // The row it was opened from says what was asked for.
  const inRow = isInRow(useReviewFrame());
  return (
    <ReviewCard workId={work.taskId} role={work.role} title={title} badge={<TaskStatusBadge task={work} />} phase={phase} hold={hold}>
      {named && work.what && !inRow && (
        <p dir="auto" className="text-[13px] text-muted-foreground">
          {saidDates(work.what)}
        </p>
      )}
      <TaskProblem work={work} />
      {phase === "making" ? (
        <ReviewMaking label={isMakingFull(work) ? t("team.product.makingFull") : t("team.card.making", { role: t(`roles.${work.role}.name`) })} />
      ) : work.status === "cancelled" && work.replacedById ? (
        <ReviewOutdated by={work.replacedById} />
      ) : work.status === "cancelled" ? (
        <p className="text-[13px] text-muted-foreground">{t("team.card.discarded")}</p>
      ) : (
        <>
          <TaskDraft workspaceId={workspaceId} work={work} busy={review.busy} effectTold={approval.data !== undefined} onRedo={setAsking} />
          <TaskDecision
            workspaceId={workspaceId}
            work={work}
            review={review}
            asking={asking}
            setAsking={setAsking}
            effect={<ApprovalNote approval={approval} />}
            cost={<CostNote kind="changes" account={account} />}
            mayApprove={approval.data?.mayApprove !== false}
          />
        </>
      )}
      <OpenTask workspaceId={workspaceId} work={work} title={title} />
    </ReviewCard>
  );
}

/** Where the work is looked at whole and edited: its studio, its campaign's plan, or the Tasks page. */
function OpenTask({ workspaceId, work, title }: { workspaceId: string; work: TaskWork; title: string }) {
  const { t } = useT();
  const studio = studioOf(work);
  const named = t("review.open.named", { title });
  const label = (
    <>
      {t("review.open")}
      <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
    </>
  );
  return (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      {studio ? (
        <Link to={studio} params={{ workspaceId }} aria-label={named}>
          {label}
        </Link>
      ) : work.campaignId ? (
        <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId: work.campaignId }} aria-label={named}>
          {label}
        </Link>
      ) : (
        <Link to="/w/$workspaceId/team/tasks" params={{ workspaceId }} aria-label={named}>
          {label}
        </Link>
      )}
    </Button>
  );
}
