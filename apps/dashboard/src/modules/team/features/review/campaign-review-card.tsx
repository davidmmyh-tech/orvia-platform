import { errorKeyOf } from "@orvistra/api-client/form";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@orvistra/ui/ui/accordion";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, PenLine } from "lucide-react";
import { useState } from "react";
import { CostNote } from "@/lib/flow/cost-note";
import { useWorkspaceAccount } from "@/lib/flow/use-workspace-account";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { ChangesForm } from "@/lib/review/changes-form";
import { ReviewBadge, ReviewCard, ReviewChanging, ReviewMaking, ReviewUnread, ReviewWaits } from "@/lib/review/review-card";
import { isInRow, ReviewFrameProvider, useReviewFrame } from "@/lib/review/review-frame";
import { useLedTo, useReviewHold, useReviewPlace } from "@/lib/review/review-place";
import type { Plan, PlanTask } from "../../shared/plan.service";
import { isPaused } from "../../shared/task-rules";
import { TaskStatusBadge } from "../../shared/task-status";
import { TaskReviewCard } from "./task-review-card";
import { useCampaignReview } from "./use-campaign-review";

/** The most lines of a plan, and drafts of a campaign, one card shows; the rest are counted, one click away. */
const CAMPAIGN_SHOWN = 3;

/**
 * A campaign as one card in the chat (ai-and-chat.md, Reviewing in the chat), however many drafts
 * it has: its draft plan, approved or sent back here; then, once it is approved, how many tasks
 * wait, are being made and are done, the first drafts to review each opening in place, and "Review
 * all" to the campaign's page. Editing a plan line by line is on the plan's page. UI only; see
 * useCampaignReview.
 */
export function CampaignReviewCard({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const { plan, campaign, answers } = useCampaignReview(workspaceId, campaignId);
  if (!plan.data || !campaign.data)
    return (
      <ReviewUnread
        workId={campaignId}
        error={plan.error ?? campaign.error}
        onRetry={() => {
          void plan.refetch();
          void campaign.refetch();
        }}
      />
    );
  // A chat that has not led to a plan yet has nothing to show.
  if (plan.data.status === "none") return null;
  const { title } = campaign.data;
  return plan.data.status === "draft" ? (
    <DraftPlan workspaceId={workspaceId} campaignId={campaignId} title={title} plan={plan.data} answers={answers} />
  ) : (
    <Running workspaceId={workspaceId} campaignId={campaignId} title={title} tasks={plan.data.tasks} created={campaign.data.state === "created"} />
  );
}

function DraftPlan({ workspaceId, campaignId, title, plan, answers }: { workspaceId: string; campaignId: string; title: string; plan: Plan; answers: ReturnType<typeof useCampaignReview>["answers"] }) {
  const { t, locale } = useT();
  const account = useWorkspaceAccount(workspaceId);
  const [asking, setAsking] = useState(false);
  const { draft, approve } = answers;
  const hold = useReviewHold(campaignId);
  const count = new Intl.NumberFormat(locale);
  const more = plan.tasks.length - CAMPAIGN_SHOWN;
  return (
    <ReviewCard workId={campaignId} role="chat" title={title} badge={<ReviewBadge state={draft.isPending ? "making" : "waiting"} />} phase={draft.isPending ? "making" : "ready"} hold={hold}>
      {plan.direction && (
        <p className="text-[13px]">
          <span className="text-muted-foreground">{t("team.card.direction")}</span> <span dir="auto">{plan.direction}</span>
        </p>
      )}
      <ol aria-label={t("team.plan.tasks")} className="space-y-1 text-sm">
        {plan.tasks.slice(0, CAMPAIGN_SHOWN).map((task, index) => (
          <li key={task.id} className="flex gap-2">
            <span className="text-muted-foreground tabular-nums">{count.format(index + 1)}.</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{t(`roles.${task.role}.name`)}</span>
              {": "}
              <span dir="auto">{saidDates(task.what)}</span>
            </span>
          </li>
        ))}
        {more > 0 && <li className="text-[13px] text-muted-foreground">{t(more === 1 ? "team.card.more.one" : "team.card.more", { count: count.format(more) })}</li>}
      </ol>
      {draft.isPending && <ReviewMaking label={t("team.plan.drafting")} />}
      {/* Kept while it is sent, out of sight: a refusal comes back to the words as they were written. */}
      {asking && (
        <div className={draft.isPending ? "hidden" : undefined}>
          <ChangesForm workspaceId={workspaceId} send={draft.mutateAsync} onClose={() => setAsking(false)} />
        </div>
      )}
      {!asking && !draft.isPending && hold?.why === "changing" && <ReviewChanging by={hold.by} />}
      {!asking && !draft.isPending && hold?.why !== "changing" && (
        <div className="space-y-3">
          <CostNote kind="plan" account={account} className="rounded-lg bg-subtle px-3 py-2" />
          {approve.error != null && (
            <p role="alert" className="text-[13px] text-error">
              {t(errorKeyOf(approve.error))}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={approve.isPending} disabled={hold !== null} aria-label={t("review.approve.named", { title })} onClick={() => approve.mutate()}>
              <Check aria-hidden />
              {t("review.approve")}
            </Button>
            <Button variant="outline" size="sm" disabled={approve.isPending} aria-label={t("review.changes.named", { title })} onClick={() => setAsking(true)}>
              <PenLine aria-hidden />
              {t("review.changes")}
            </Button>
            <ReviewWaits hold={hold} />
          </div>
        </div>
      )}
      <Button asChild variant="ghost" size="sm" className="-ms-2">
        <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId }}>
          {t("team.next.plan")}
          <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
        </Link>
      </Button>
    </ReviewCard>
  );
}

/** Where a task stands among the campaign's, for the card's counts: what stopped is counted with what waits for a review, as both need the person. */
const standing = (task: PlanTask): "wait" | "make" | "done" =>
  task.status === "in_review" || task.status === "failed" || (task.status !== null && isPaused({ status: task.status, error: task.error })) ? "wait" : task.status === "approved" ? "done" : "make";

function Running({ workspaceId, campaignId, title, tasks: planned, created }: { workspaceId: string; campaignId: string; title: string; tasks: readonly PlanTask[]; created: boolean }) {
  const { t, locale } = useT();
  // A task that was cancelled is nothing the campaign still waits for.
  const tasks = planned.filter((task) => task.status !== "cancelled");
  const count = new Intl.NumberFormat(locale);
  const of = (which: ReturnType<typeof standing>) => tasks.filter((task) => standing(task) === which);
  const waiting = of("wait");
  const making = of("make").length;
  const { hold } = useReviewPlace();
  /** The draft open in place: it stays listed while it is made again, so what comes back is seen where it was sent from. */
  const [open, setOpen] = useState("");
  // Led here to review: the first draft that is ready opens, else the first that stopped. One already open stays.
  useLedTo([campaignId], () => {
    const next = waiting.find((task) => task.status === "in_review" && hold(task.id)?.why !== "changing") ?? waiting[0];
    if (next && !waiting.some((task) => task.id === open)) setOpen(next.id);
  });
  const shown = tasks.filter((task) => task.id === open || waiting.slice(0, CAMPAIGN_SHOWN).includes(task));
  const more = waiting.filter((task) => !shown.includes(task)).length;
  const inRow = isInRow(useReviewFrame());
  // The one thing to answer, once there was only one: it stays open as it is answered, not swapped for a row.
  const [only, setOnly] = useState<string | null>(null);
  if (inRow && only === null && open === "" && shown.length === 1) setOnly(shown[0]!.id);
  const alone = only !== null && shown.every((task) => task.id === only) ? only : null;
  return (
    <ReviewCard
      workId={campaignId}
      role="chat"
      title={title}
      badge={waiting.length > 0 ? <ReviewBadge state="waiting" /> : making > 0 ? <ReviewBadge state="making" /> : <Badge variant="ok">{t("team.card.done")}</Badge>}
      phase={waiting.length > 0 ? "ready" : making > 0 ? "making" : "settled"}
    >
      {/* The row it was opened from counts what waits. */}
      {!inRow && (
      <ul aria-label={t("team.card.counts")} className="flex flex-wrap gap-2 text-[13px]">
        <li>
          <Badge variant={waiting.length > 0 ? "warn" : "off"}>{t("team.card.count.wait", { count: count.format(waiting.length) })}</Badge>
        </li>
        <li>
          <Badge variant={making > 0 ? "info" : "off"}>{t("team.card.count.make", { count: count.format(making) })}</Badge>
        </li>
        <li>
          <Badge variant="off">{t("team.card.count.done", { count: count.format(of("done").length), total: count.format(tasks.length) })}</Badge>
        </li>
      </ul>
      )}
      {alone !== null && (
        <ReviewFrameProvider value="unframed">
          <TaskReviewCard workspaceId={workspaceId} taskId={alone} />
        </ReviewFrameProvider>
      )}
      {alone === null && shown.length > 0 && (
        <Accordion type="single" collapsible value={open} onValueChange={setOpen} className={inRow ? "border-y border-border" : "rounded-lg border border-border"}>
          {shown.map((task) => (
            <AccordionItem key={task.id} value={task.id} className={inRow ? undefined : "px-3"}>
              <AccordionTrigger className="py-3">
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block text-[13px] font-normal text-muted-foreground">{t(`roles.${task.role}.name`)}</span>
                    <span className="line-clamp-2">
                      <bdi>{saidDates(task.what)}</bdi>
                    </span>
                  </span>
                  {task.status === "in_review" && hold(task.id)?.why === "changing" ? <ReviewBadge state="outdated" /> : task.status && <TaskStatusBadge task={{ status: task.status, error: task.error }} />}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-3">
                <ReviewFrameProvider value="in_live_row">
                  <TaskReviewCard workspaceId={workspaceId} taskId={task.id} />
                </ReviewFrameProvider>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
      {waiting.length === 0 && <p className="text-[13px] text-muted-foreground">{t(created ? "team.plan.created" : making > 0 ? "team.card.quiet" : "team.card.allApproved")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant={waiting.length > 0 ? "outline" : "ghost"} size="sm">
          <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId }}>
            {waiting.length > 1 ? t("team.card.reviewAll", { count: count.format(waiting.length) }) : t("team.card.open")}
            <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        </Button>
        {created && (
          <Button asChild variant="outline" size="sm">
            <Link to="/w/$workspaceId/calendar" params={{ workspaceId }}>
              {t("team.next.calendar")}
            </Link>
          </Button>
        )}
        {more > 0 && <span className="text-[13px] text-muted-foreground">{t(more === 1 ? "team.card.waiting.more.one" : "team.card.waiting.more", { count: count.format(more) })}</span>}
      </div>
    </ReviewCard>
  );
}
