import type { SharedKey } from "@orvia/i18n";
import { useI18n } from "@orvia/i18n/react";
import type { ComponentProps, ReactNode } from "react";
import { Alert, AlertDescription } from "../ui/alert";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

/** A form error, from React Hook Form or elsewhere: its message is a translation key. */
export type FormMessage = { message?: string };

/** The text of a form error: its key translated; anything unknown is a generic message, or, in an English-only app, the message itself. */
export function useFormMessage(error?: FormMessage): string | undefined {
  const { t, has, canSwitch } = useI18n<SharedKey>();
  if (!error) return undefined;
  const key = error.message ?? "";
  if (has(key)) return t(key);
  // An English-only app (the admin) writes its own messages as English text.
  return !canSwitch && key ? key : t("validation.invalid");
}

/** ids and aria wiring for a control inside a Field. */
export function fieldAria(id: string, { hint, error }: { hint?: string; error?: FormMessage }) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}

type FieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: FormMessage;
  children: ReactNode;
};

/** Label, control, hint and error, wired for screen readers. Put any control inside, with fieldAria(). */
export function Field({ id, label, hint, error, children }: FieldProps) {
  const errorText = useFormMessage(error);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !errorText && (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      )}
      {errorText && (
        <p id={`${id}-error`} className="text-[13px] font-semibold text-error">
          {errorText}
        </p>
      )}
    </div>
  );
}

/** A text input in a Field. With React Hook Form, spread `form.register("name")` into it. */
export function TextField({
  id,
  label,
  hint,
  error,
  ...input
}: Omit<FieldProps, "children"> & ComponentProps<typeof Input>) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Input {...fieldAria(id, { hint, error })} {...input} />
    </Field>
  );
}

/** The form's own error (a failed request no field shows), above the buttons. */
export function FormError({ error }: { error?: FormMessage }) {
  const text = useFormMessage(error);
  if (!text) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}
