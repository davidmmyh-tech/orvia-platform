import { FormError } from "@orvistra/ui/app/form-field";
import { ChangeDialog, ReasonField } from "../../shared/change.dialog";
import { useEndGivenPlan } from "./use-give-plan";

/** Staff end a plan they gave, before its period is over (given-plans.md). UI only; see useEndGivenPlan. */
export function EndGivenPlanDialog({ accountId }: { accountId: string }) {
  const f = useEndGivenPlan(accountId);
  const { errors } = f.form.formState;
  return (
    <ChangeDialog
      trigger="End plan"
      title="End this plan now?"
      description="It stops at once: the store goes offline and one workspace stays open. Nothing is deleted. Anything the owner bought on this plan ends with it, so refund that first. The owner is told by email that it ended, not why."
      doneText="The plan ended."
      action="End plan"
      form={f}
      onSubmit={() => void f.submit()}
    >
      <FormError error={errors.root} />
      <ReasonField id="end-given-reason" error={errors.reason} register={f.form.register("reason")} />
    </ChangeDialog>
  );
}
