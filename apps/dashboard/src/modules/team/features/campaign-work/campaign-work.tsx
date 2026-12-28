import { errorKeyOf } from "@orvistra/api-client/form";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { isPaused } from "../../shared/task-rules";
import { TaskStatusBadge } from "../../shared/task-status";
import type { TaskWork } from "../../shared/task.service";
import { useCampaignWork } from "./use-campaign-work";

/**
 * On a campaign's page (ai-and-chat.md, Campaigns; plan 17, fix 8): where its work stands. With no
 * plan or a draft one, that and the way to the plan. Once the plan is approved: how many tasks
 * wait for the person, are being made and are done, then the tasks that wait and the ones being
 * made, each opening its review in place as on the Tasks page. Every task is on the plan's page.
 * UI only; see useCampaignWork.
 */
export function CampaignWork({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const { t, locale } = useT();
  const { plan, waiting, working, done, tasksPending, tasksError, retryTasks } = useCampaignWork(workspaceId, campaignId);
  const [open, setOpen] = useState<TaskWork | null>(null);
  const heading = useId();
  const count = new Intl.NumberFormat(locale);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  const toPlan = (label: string, variant: "ghost" | "outline" = "outline") => (
    <Button asChild variant={variant} size="sm">
      <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId }}>
        {label}
        <ChevronRight aria-hidden className="rtl:rotate-180" />
      </Link>
    </Button>
  );
  const failed = (what: string, error: unknown, retry: () => void) => (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {what} {t(errorKeyOf(error))}
        </span>
        <Button variant="outline" size="sm" onClick={retry}>
          {t("team.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
  /** A note in the section's frame: where the plan stands, and the way to it. */
  const note = (title: string, body: string, action: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
  const rows = (label: string, tasks: readonly TaskWork[]) =>
    tasks.length > 0 && (
      <div className="space-y-2">
        <h3 className="text-[13px] font-semibold text-muted-foreground">{label}</h3>
        <ul aria-label={label} className="divide-y divide-border rounded-2xl border border-border bg-card">
          {tasks.map((task) => (
            <li key={task.taskId}>
              <button type="button" onClick={() => setOpen(task)} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
                <AgentAvatar id={task.role} size={28} />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-medium" dir="auto">
                    {saidDates(task.what)}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">{[t(`roles.${task.role}.name`), when.format(new Date(task.updatedAt))].join(" · ")}</span>
                  {/* Why it is paused, in full: the badge alone does not say what to do. */}
                  {isPaused(task) && task.error && <span className="block text-[13px] font-medium">{t(`team.task.error.${task.error}`)}</span>}
                </span>
                <TaskStatusBadge task={task} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <section aria-labelledby={heading} className="space-y-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={heading} className="font-display text-lg font-semibold">
          {t("team.campaignWork.title")}
        </h2>
        {plan.data?.status === "approved" && toPlan(t("team.campaignWork.all"), "ghost")}
      </div>

      {plan.isPending ? (
        <Loader className="min-h-40 justify-center" label={t("team.campaignWork.loading")} />
      ) : plan.isError ? (
        failed(t("team.plan.loadFailed"), plan.error, () => void plan.refetch())
      ) : plan.data.status === "none" ? (
        note(t("team.plan.empty.title"), t("team.campaignWork.none"), toPlan(t("team.next.plan")))
      ) : plan.data.status === "draft" ? (
        note(
          t("team.campaignWork.draft.title"),
          t(plan.data.tasks.length === 1 ? "team.campaignWork.draft.one" : "team.campaignWork.draft", { count: count.format(plan.data.tasks.length) }),
          toPlan(t("team.campaignWork.draft.open")),
        )
      ) : tasksPending ? (
        <Loader className="min-h-40 justify-center" label={t("team.campaignWork.loading")} />
      ) : tasksError || !waiting.data || !working.data || !done.data ? (
        failed(t("team.tasks.failed"), tasksError, retryTasks)
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label={t("team.tasks.group.needs_you")} value={count.format(waiting.data.needsYou)} hint={t("team.campaignWork.waiting.hint")} />
            <StatCard label={t("team.tasks.group.working")} value={count.format(working.data.items.length)} hint={t("team.campaignWork.working.hint")} />
            <StatCard label={t("team.tasks.group.done")} value={count.format(done.data.items.length)} hint={t("team.campaignWork.done.hint")} />
          </div>
          {rows(t("team.tasks.group.needs_you"), waiting.data.items)}
          {rows(t("team.tasks.group.working"), working.data.items)}
          {waiting.data.items.length === 0 && working.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t("team.campaignWork.quiet")}</p>}
        </>
      )}
      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open.taskId} roleId={open.role} onClose={() => setOpen(null)} />}
    </section>
  );
}
