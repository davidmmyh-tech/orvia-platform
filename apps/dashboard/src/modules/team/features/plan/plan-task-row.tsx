import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { formatNumber } from "@orvistra/content";
import { FileText, Pencil, RotateCw, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import type { Plan, PlanTask } from "../../shared/plan.service";
import { DroppedNote } from "@/lib/flow/dropped-note";
import { PausedWay } from "@/lib/flow/paused-way";
import { isPaused } from "../../shared/task-rules";
import { TaskStatusBadge } from "../../shared/task-status";
import { briefOf, briefPartOf } from "../../shared/brief";
import { BriefEditor } from "../../shared/brief-editor";
import { BriefView } from "../../shared/brief-view";
import { TASK_WHAT_MAX } from "./plan-task.schema";
import { usePlanTaskForm } from "./use-plan";

type RowProps = {
  workspaceId: string;
  campaignId: string;
  task: PlanTask;
  /** Its place in the plan, from 1. */
  number: number;
  /** The task it starts after, as "2. Social manager". */
  after: string | null;
  /** Edit and Remove are offered: the plan is a draft. */
  editable: boolean;
  editing: boolean;
  /** Another task is open or being removed, or the plan is busy. */
  locked: boolean;
  removing: boolean;
  /** This failed task is being queued again. */
  retrying: boolean;
  onRetry: () => void;
  /** Opens the task's draft, to read it and decide. */
  onReview: () => void;
  onEdit: () => void;
  onClose: () => void;
  onSaved: (plan: Plan) => void;
  onRemove: () => void;
  /** The storage the account has left, for pictures added to a line's brief; null when it has no limit. */
  leftBytes: number | null;
  /** The plan has a Designer's task: a video's scene can be that task's n-th picture. */
  designer: boolean;
};

/**
 * A task of a plan as a summary row: who makes it, what, what was decided for it (its brief: the
 * pictures, the storyboard, the page's sections), for which products and after which task. In a
 * draft plan it opens to change its text and its brief, one row at a time; after approval the
 * brief is read only. Once it ran: the credits
 * it used, why it is paused or failed, a way to run a failed one again, and its draft to review. UI only.
 */
export function PlanTaskRow(props: RowProps) {
  const { task, number, after, editable, editing, locked, removing, retrying, onRetry, onReview, onEdit, onRemove } = props;
  const { t, locale } = useT();
  const role = t(`roles.${task.role}.name`);
  const name = `${String(number)}. ${role}`;
  const brief = briefOf(task.brief);
  return (
    <li className="flex gap-3.5 px-4 py-4">
      <AgentAvatar id={task.role} size={40} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{name}</h3>
          {task.status && <TaskStatusBadge task={{ status: task.status, error: task.error }} />}
        </div>
        {editing ? (
          <EditForm {...props} />
        ) : (
          <>
            <p dir="auto">{saidDates(task.what)}</p>
            {brief && (
              <section aria-label={t("team.brief.title.named", { task: name })} className="space-y-1.5 rounded-lg bg-subtle px-3 py-2">
                <h4 className="text-[13px] font-semibold">{t("team.brief.title")}</h4>
                <BriefView workspaceId={props.workspaceId} brief={brief} />
              </section>
            )}
            {/* What was decided for it and could not be read: the person decides it with Edit, or asks again. */}
            <DroppedNote dropped={task.dropped} />
            {(task.products.length > 0 || after) && (
              <p className="text-[13px] text-muted-foreground">
                {[
                  task.products.length > 0 && t("team.plan.task.products", { names: task.products.map((product) => product.name).join(", ") }),
                  after && t("team.plan.task.after", { task: after }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {task.credits > 0 && <p className="text-[13px] text-muted-foreground">{t("team.task.credits", { count: formatNumber(task.credits, locale) })}</p>}
            {task.error && (
              <p role="status" className={task.status === "failed" ? "text-[13px] font-semibold text-error" : "text-[13px] font-medium"}>
                {t(`team.task.error.${task.error}`)}
              </p>
            )}
            {(task.status === "in_review" || task.status === "approved" || task.status === "changes_requested") && (
              <div className="pt-1">
                <Button variant={task.status === "in_review" ? "default" : "outline"} size="sm" aria-label={t(task.status === "in_review" ? "team.review.open.named" : "team.review.see.named", { task: name })} onClick={onReview}>
                  <FileText aria-hidden />
                  {t(task.status === "in_review" ? "team.review.open" : "team.review.see")}
                </Button>
              </div>
            )}
            {/* Failed, or paused with its reason (no credits, no plan): run it again now, without waiting for the team to come back to it. */}
            {(task.status === "failed" || (task.status !== null && isPaused({ status: task.status, error: task.error }))) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button variant="outline" size="sm" loading={retrying} disabled={locked && !retrying} aria-label={t("team.task.retry.named", { task: name })} onClick={onRetry}>
                  <RotateCw aria-hidden />
                  {t("team.task.retry")}
                </Button>
                {/* Paused for credits, a plan or the brief: the way to end it, for who may. */}
                {task.status === "queued" && <PausedWay workspaceId={props.workspaceId} reason={task.error} />}
              </div>
            )}
            {editable && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="outline" size="sm" disabled={locked} aria-label={t("team.plan.task.edit.named", { task: name })} onClick={onEdit}>
                  <Pencil aria-hidden />
                  {t("team.plan.task.edit")}
                </Button>
                <Button variant="outline" size="sm" loading={removing} disabled={locked && !removing} aria-label={t("team.plan.task.remove.named", { task: name })} onClick={onRemove}>
                  <Trash2 aria-hidden />
                  {t("team.plan.task.remove")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function EditForm({ workspaceId, campaignId, task, onClose, onSaved, leftBytes, designer }: RowProps) {
  const { t } = useT();
  const { form, submit, pending, brief, setBrief, problem } = usePlanTaskForm(workspaceId, campaignId, task, onSaved);
  const { errors } = form.formState;
  const id = `plan-task-${task.id}`;
  const hint = t("team.plan.task.what.hint", { max: String(TASK_WHAT_MAX) });
  return (
    <form className="space-y-3" onSubmit={submit} noValidate>
      <FormError error={errors.root} />
      <Field id={id} label={t("team.plan.task.what")} hint={hint} error={errors.what}>
        <Textarea {...fieldAria(id, { hint, error: errors.what })} rows={3} dir="auto" maxLength={TASK_WHAT_MAX} {...form.register("what")} />
      </Field>
      {briefPartOf(task.role) && (
        <fieldset className="space-y-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">{t("team.brief.title")}</legend>
          <p className="text-[13px] text-muted-foreground">{t("team.brief.edit.hint")}</p>
          <BriefEditor workspaceId={workspaceId} role={task.role} value={brief} onChange={setBrief} library={{ leftBytes }} designer={designer} disabled={pending} />
        </fieldset>
      )}
      {/* Always there, so saying why it cannot be saved moves nothing. */}
      <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
        {problem ? t(`team.brief.problem.${problem}`) : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {t("team.plan.task.done")}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onClose}>
          {t("team.plan.task.cancel")}
        </Button>
      </div>
    </form>
  );
}
