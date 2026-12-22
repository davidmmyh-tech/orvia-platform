import { formatNumber } from "@orvistra/content";
import { RateOutput } from "@/lib/feedback/rate-output";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, ListChecks, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { PlanTaskRow } from "./plan-task-row";
import { usePlan } from "./use-plan";

/**
 * A campaign's plan (plan-and-tasks.md): the Team lead's tasks, which the person edits and
 * approves before anything runs; then the tasks with their status. UI only; see usePlan.
 */
export function PlanPage({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const { t, locale } = useT();
  const { plan, notFound, drafting, ask, removing, remove, approving, approve, retrying, retry, error, show } = usePlan(workspaceId, campaignId);
  const [open, setOpen] = useState<string | null>(null);
  /** The task whose draft is open for review. */
  const [reviewing, setReviewing] = useState<string | null>(null);
  // What to change when the plan is asked again; empty asks for a new one.
  const [note, setNote] = useState("");

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId }}>
        <ArrowLeft aria-hidden className="rtl:rotate-180" />
        {t("team.plan.back")}
      </Link>
    </Button>
  );

  if (plan.isPending) return <PageLoader />;
  if (plan.isError) {
    return (
      <Alert variant={notFound ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(notFound ? "team.plan.notFound" : "team.plan.loadFailed")}
          {notFound ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
                {t("team.plan.toCampaigns")}
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => void plan.refetch()}>
              {t("team.retry")}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  const { status, tasks, credits, approvedAt, approvedByName } = plan.data;
  const busy = drafting || approving || removing !== null || retrying !== null;
  const nameOf = (id: string | null) => {
    const at = tasks.findIndex((task) => task.id === id);
    return at === -1 ? null : `${String(at + 1)}. ${t(`roles.${tasks[at]!.role}.name`)}`;
  };
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        {back}
        <h1 className="text-2xl font-semibold">{t("team.plan.title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t(status === "approved" ? "team.plan.intro.approved" : "team.plan.intro")}</p>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{t(`error.${error}` as never)}</AlertDescription>
        </Alert>
      )}

      {status === "none" && (
        <div className="rounded-2xl border bg-card px-6 py-10 text-center">
          <h2 className="text-lg font-semibold">{t("team.plan.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-md text-muted-foreground">{t("team.plan.empty.body")}</p>
          <Button className="mt-5" loading={drafting} onClick={() => ask()}>
            <ListChecks aria-hidden />
            {t("team.plan.ask")}
          </Button>
          <p role="status" className="mt-3 min-h-5 text-[13px] text-muted-foreground">
            {drafting && t("team.plan.drafting")}
          </p>
        </div>
      )}

      {status !== "none" && (
        <>
          <ol aria-label={t("team.plan.tasks")} className="divide-y rounded-2xl border bg-card">
            {tasks.map((task, index) => (
              <PlanTaskRow
                key={task.id}
                workspaceId={workspaceId}
                campaignId={campaignId}
                task={task}
                number={index + 1}
                after={nameOf(task.waitsForId)}
                editable={status === "draft"}
                editing={open === task.id}
                locked={busy || open !== null}
                removing={removing === task.id}
                retrying={retrying === task.id}
                onRetry={() => retry(task.id)}
                onReview={() => setReviewing(task.id)}
                onEdit={() => setOpen(task.id)}
                onClose={() => setOpen(null)}
                onSaved={(saved) => {
                  show(saved);
                  setOpen(null);
                }}
                onRemove={() => remove(task.id)}
              />
            ))}
          </ol>
          {reviewing && tasks.some((task) => task.id === reviewing) && (
            <TaskReviewDialog workspaceId={workspaceId} taskId={reviewing} roleId={tasks.find((task) => task.id === reviewing)!.role} onClose={() => setReviewing(null)} />
          )}

          {plan.data.id && <RateOutput workspaceId={workspaceId} kind="campaign_plan" outputId={plan.data.id} />}
          <p className="text-[13px] text-muted-foreground">
            {[
              t("team.plan.credits", { count: formatNumber(credits, locale) }),
              approvedAt &&
                (approvedByName
                  ? t("team.plan.approved.by", { name: approvedByName, date: dates.format(new Date(approvedAt)) })
                  : t("team.plan.approved.on", { date: dates.format(new Date(approvedAt)) })),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>

          {status === "draft" && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button loading={approving} disabled={open !== null || (busy && !approving)} onClick={approve}>
                  <Check aria-hidden />
                  {t("team.plan.approve")}
                </Button>
                <Button variant="outline" loading={drafting} disabled={open !== null || (busy && !drafting)} onClick={() => ask(note)}>
                  <RefreshCw aria-hidden />
                  {t("team.plan.askAgain")}
                </Button>
              </div>
              {/* Regenerate with a note (plan 15): what to change in the plan as it is. */}
              <Textarea aria-label={t("team.plan.note")} placeholder={t("team.plan.note.hint")} rows={2} maxLength={1000} value={note} disabled={drafting} onChange={(event) => setNote(event.target.value)} />
              <p role="status" className="min-h-5 text-[13px] text-muted-foreground">
                {drafting ? t("team.plan.drafting") : t("team.plan.approve.hint")}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
