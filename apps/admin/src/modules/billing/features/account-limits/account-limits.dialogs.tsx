/**
 * The dialogs of one account's limits: set or clear an override, give or take back a gift
 * (free-account.md, gifts.md). UI only.
 */
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useState } from "react";
import { Controller, type FieldError } from "react-hook-form";
import type { LimitFeature } from "../../shared/billing.service";
import { useClearOverride, useSetOverride } from "./use-account-limits";

export const FEATURE_LABELS: Record<LimitFeature, string> = {
  users: "Users",
  workspaces: "Workspaces",
  aiCredits: "AI credits a month",
  storageMb: "Storage (MB)",
};

type Form = { pending: boolean; done: boolean; reset: () => void };

/** A dialog that keeps its confirmation until closed, and cannot close mid-save. UI only. */
export function ChangeDialog({
  trigger,
  title,
  description,
  doneText,
  form,
  children,
  onSubmit,
  action,
}: {
  trigger: string;
  title: string;
  description: string;
  doneText: string;
  form: Form;
  children: ReactNode;
  onSubmit: () => void;
  action: string;
}) {
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && form.pending) return;
    if (next) form.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {form.done ? (
          <div className="space-y-4">
            <p role="status">{doneText}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
            noValidate
          >
            {children}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={form.pending}>
                {action}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ReasonField({
  id,
  error,
  register,
}: {
  id: string;
  error?: FieldError;
  register: object;
}) {
  return (
    <Field id={id} label="Reason (for the audit record)" error={error}>
      <Textarea {...fieldAria(id, { error })} {...register} />
    </Field>
  );
}

/** Staff set one feature's limit for this account, with a reason. UI only; see useSetOverride. */
export function SetOverrideDialog({
  accountId,
  feature,
}: {
  accountId: string;
  feature: LimitFeature;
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
  feature: LimitFeature;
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
