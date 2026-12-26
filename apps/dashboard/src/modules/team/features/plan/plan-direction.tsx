import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Pencil } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Plan } from "../../shared/plan.service";
import { DIRECTION_MAX } from "./plan-task.schema";
import { usePlanDirectionForm } from "./use-plan";

/**
 * A plan's direction (plan-and-tasks.md, The direction): the few lines everything made for the
 * campaign follows, at the top of the plan. A locked summary that opens to be written while the
 * plan is a draft; read only once it is approved. Written by the person, it is theirs and asking
 * for the plan again keeps it; emptied, the next plan writes one anew. UI only; see usePlanDirectionForm.
 */
export function PlanDirection({ workspaceId, campaignId, direction, editable, editing, locked, onEdit, onClose, onSaved }: { workspaceId: string; campaignId: string; direction: string; editable: boolean; editing: boolean; /** Something else is open, or the plan is busy. */ locked: boolean; onEdit: () => void; onClose: () => void; onSaved: (plan: Plan) => void }) {
  const { t } = useT();
  if (!editable && !direction) return null;
  return (
    <section aria-labelledby="plan-direction-title" className="space-y-2 rounded-2xl border bg-card px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="plan-direction-title" className="font-semibold">
          {t("team.plan.direction")}
        </h2>
        {editable && !editing && (
          <Button variant="outline" size="sm" disabled={locked} onClick={onEdit}>
            <Pencil aria-hidden />
            {t(direction ? "team.plan.direction.edit" : "team.plan.direction.write")}
          </Button>
        )}
      </div>
      {editing ? (
        <DirectionForm workspaceId={workspaceId} campaignId={campaignId} direction={direction} onClose={onClose} onSaved={onSaved} />
      ) : direction ? (
        <p dir="auto" className="whitespace-pre-line">
          {direction}
        </p>
      ) : (
        <p className="text-[13px] text-muted-foreground">{t("team.plan.direction.none")}</p>
      )}
    </section>
  );
}

function DirectionForm({ workspaceId, campaignId, direction, onClose, onSaved }: { workspaceId: string; campaignId: string; direction: string; onClose: () => void; onSaved: (plan: Plan) => void }) {
  const { t } = useT();
  const { form, submit, pending } = usePlanDirectionForm(workspaceId, campaignId, direction, onSaved);
  const { errors } = form.formState;
  const id = "plan-direction";
  const hint = t("team.plan.direction.hint", { max: String(DIRECTION_MAX) });
  return (
    <form className="space-y-3" onSubmit={submit} noValidate>
      <FormError error={errors.root} />
      <Field id={id} label={t("team.plan.direction.label")} hint={hint} error={errors.direction}>
        <Textarea {...fieldAria(id, { hint, error: errors.direction })} rows={4} dir="auto" maxLength={DIRECTION_MAX} {...form.register("direction")} />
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
