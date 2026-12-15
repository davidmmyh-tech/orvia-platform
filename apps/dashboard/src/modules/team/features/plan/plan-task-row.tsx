import { AgentAvatar } from "@orvia/ui/app/agent-avatar";
import { Field, fieldAria, FormError } from "@orvia/ui/app/form-field";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Textarea } from "@orvia/ui/ui/textarea";
import { Pencil, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Plan, PlanTask, TaskStatus } from "../../shared/plan.service";
import { TASK_WHAT_MAX } from "./plan-task.schema";
import { usePlanTaskForm } from "./use-plan";

/** One tone per meaning (design skill, Status tones). */
const TONE: Record<TaskStatus, "info" | "ok" | "warn" | "bad" | "off"> = {
  queued: "info",
  waiting: "off",
  working: "info",
  in_review: "warn",
  approved: "ok",
  changes_requested: "warn",
  failed: "bad",
  cancelled: "off",
};

type RowProps = {
  workspaceId: string;
  campaignId: string;
  task: PlanTask;
  /** Its place in the plan, from 1. */
  number: number;
  /** The task it starts after, as "2. Copywriter". */
  after: string | null;
  /** Edit and Remove are offered: the plan is a draft. */
  editable: boolean;
  editing: boolean;
  /** Another task is open or being removed, or the plan is busy. */
  locked: boolean;
  removing: boolean;
  onEdit: () => void;
  onClose: () => void;
  onSaved: (plan: Plan) => void;
  onRemove: () => void;
};

/**
 * A task of a plan as a summary row: who makes it, what, for which products and after which
 * task. In a draft plan it opens to change its text, one row at a time. UI only.
 */
export function PlanTaskRow(props: RowProps) {
  const { task, number, after, editable, editing, locked, removing, onEdit, onRemove } = props;
  const { t } = useT();
  const role = t(`roles.${task.role}.name`);
  const name = `${String(number)}. ${role}`;
  return (
    <li className="flex gap-3.5 px-4 py-4">
      <AgentAvatar id={task.role} size={40} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{name}</h3>
          {task.status && <Badge variant={TONE[task.status]}>{t(`team.task.status.${task.status}`)}</Badge>}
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
