import { Field, fieldAria } from "@orvistra/ui/app/form-field";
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
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useState } from "react";
import type { FieldError } from "react-hook-form";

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
