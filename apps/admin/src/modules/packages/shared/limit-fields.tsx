import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { type Control, Controller, type FieldError, type FieldErrors, type UseFormRegister, type UseFormWatch } from "react-hook-form";
import { LIMIT_LABELS } from "./package-labels";
import { LIMIT_KEYS } from "./limits.schema";

type LimitForm = Record<string, { unlimited: boolean; max: string }>;

/** Each feature: an unlimited switch, or the most allowed. `prefix` is the limits' path in the form. UI only. */
export function LimitFields({ idPrefix, prefix, control, register, watch, errors }: { idPrefix: string; prefix: string; control: Control<LimitForm>; register: UseFormRegister<LimitForm>; watch: UseFormWatch<LimitForm>; errors: FieldErrors<LimitForm> }) {
  return (
    <>
      <p className="text-sm text-muted-foreground">Users counts members and invites still waiting. AI credits are each month&apos;s allowance.</p>
      {LIMIT_KEYS.map((key) => {
        const id = `${idPrefix}-limit-${key}`;
        const error = errors[key]?.max as FieldError | undefined;
        return (
          <div key={key} className="grid items-start gap-3 sm:grid-cols-[12rem_1fr]">
            <Controller
              control={control}
              name={`${prefix}${key}.unlimited`}
              render={({ field }) => (
                <div className="flex items-center gap-3 pt-2">
                  <Switch id={`${id}-unlimited`} checked={field.value as unknown as boolean} onCheckedChange={field.onChange} />
                  <Label htmlFor={`${id}-unlimited`}>{`${LIMIT_LABELS[key]}: unlimited`}</Label>
                </div>
              )}
            />
            <Field id={id} label={`${LIMIT_LABELS[key]}: most allowed`} error={error}>
              <Input inputMode="numeric" dir="ltr" className="max-w-40" disabled={watch(`${prefix}${key}.unlimited`) as unknown as boolean} {...fieldAria(id, { error })} {...register(`${prefix}${key}.max`)} />
            </Field>
          </div>
        );
      })}
    </>
  );
}
