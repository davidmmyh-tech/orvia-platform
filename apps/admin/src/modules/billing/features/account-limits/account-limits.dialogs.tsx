/**
 * The dialogs of one account's limits: set or clear an override (free-account.md). UI only.
 */
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { Controller } from "react-hook-form";
import type { PlanFeature } from "../../shared/billing.service";
import { ChangeDialog, ReasonField } from "../../shared/change.dialog";
import { useClearOverride, useSetOverride } from "./use-account-limits";

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  users: "Users",
  workspaces: "Workspaces",
  aiCredits: "AI credits a month",
  storageMb: "Storage (MB)",
};

/** Staff set one feature's limit for this account, with a reason. UI only; see useSetOverride. */
export function SetOverrideDialog({
  accountId,
  feature,
}: {
  accountId: string;
  feature: PlanFeature;
}) {
  const f = useSetOverride(accountId, feature);
  const errors = f.form.formState.errors;
  const id = `override-${feature}`;
  return (
    <ChangeDialog
      trigger="Override"
      title={`Override ${FEATURE_LABELS[feature].toLowerCase()} for this account?`}
      description="It replaces the plan's limit until cleared, whatever the plan. It doesn't give a plan to an account without one."
      doneText="Saved."
      action="Save override"
      form={f}
      onSubmit={() => void f.submit()}
    >
      <FormError error={errors.root} />
      <Controller
        control={f.form.control}
        name="unlimited"
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Switch id={`${id}-unlimited`} checked={field.value} onCheckedChange={field.onChange} />
            <Label htmlFor={`${id}-unlimited`}>Unlimited</Label>
          </div>
        )}
      />
      <Field id={`${id}-max`} label="Most allowed" error={errors.max}>
        <Input
          inputMode="numeric"
          dir="ltr"
          className="max-w-40"
          disabled={f.form.watch("unlimited")}
          {...fieldAria(`${id}-max`, { error: errors.max })}
          {...f.form.register("max")}
        />
      </Field>
      <ReasonField id={`${id}-reason`} error={errors.reason} register={f.form.register("reason")} />
    </ChangeDialog>
  );
}

/** Staff clear an override: the plan's limit applies again. UI only; see useClearOverride. */
export function ClearOverrideDialog({
  accountId,
  feature,
}: {
  accountId: string;
  feature: PlanFeature;
}) {
  const f = useClearOverride(accountId, feature);
  const errors = f.form.formState.errors;
  return (
    <ChangeDialog
      trigger="Clear"
      title={`Clear the ${FEATURE_LABELS[feature].toLowerCase()} override?`}
      description="The plan's limit applies again. Nothing the account has is removed."
      doneText="Cleared."
      action="Clear override"
      form={f}
      onSubmit={() => void f.submit()}
    >
      <FormError error={errors.root} />
      <ReasonField
        id={`clear-${feature}-reason`}
        error={errors.reason}
        register={f.form.register("reason")}
      />
    </ChangeDialog>
  );
}
