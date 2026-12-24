import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { formatNumber } from "@orvistra/content";
import { FileText, Pencil, RotateCw, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Plan, PlanTask } from "../../shared/plan.service";
import { TASK_TONE } from "../../shared/task-work";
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
};

/**
 * A task of a plan as a summary row: who makes it, what, for which products and after which
 * task. In a draft plan it opens to change its text, one row at a time. Once it ran: the credits
 * it used, why it is paused or failed, a way to run a failed one again, and its draft to review. UI only.
 */
export function PlanTaskRow(props: RowProps) {
  const { task, number, after, editable, editing, locked, removing, retrying, onRetry, onReview, onEdit, onRemove } = props;
  const { t, locale } = useT();
  const role = t(`roles.${task.role}.name`);
  const name = `${String(number)}. ${role}`;
  return (
    <li className="flex gap-3.5 px-4 py-4">
      <AgentAvatar id={task.role} size={40} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{name}</h3>
          {task.status && <Badge variant={TASK_TONE[task.status]}>{t(`team.task.status.${task.status}`)}</Badge>}
        </div>
        {editing ? (
          <EditForm {...props} />
        ) : (
          <>
            <p dir="auto">{task.what}</p>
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
              <p role="status" className={task.status === "failed" ? "text-[13px] font-semibold text-error" : "text-[13px] text-muted-foreground"}>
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
            {(task.status === "failed" || (task.status === "queued" && task.error !== null)) && (
              <div className="pt-1">
                <Button variant="outline" size="sm" loading={retrying} disabled={locked && !retrying} aria-label={t("team.task.retry.named", { task: name })} onClick={onRetry}>
                  <RotateCw aria-hidden />
                  {t("team.task.retry")}
                </Button>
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

function EditForm({ workspaceId, campaignId, task, onClose, onSaved }: RowProps) {
  const { t } = useT();
  const { form, submit, pending } = usePlanTaskForm(workspaceId, campaignId, task, onSaved);
  const { errors } = form.formState;
  const id = `plan-task-${task.id}`;
  const hint = t("team.plan.task.what.hint", { max: String(TASK_WHAT_MAX) });
  return (
    <form className="space-y-3" onSubmit={submit} noValidate>
      <FormError error={errors.root} />
      <Field id={id} label={t("team.plan.task.what")} hint={hint} error={errors.what}>
        <Textarea {...fieldAria(id, { hint, error: errors.what })} rows={3} dir="auto" maxLength={TASK_WHAT_MAX} {...form.register("what")} />
      </Field>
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
