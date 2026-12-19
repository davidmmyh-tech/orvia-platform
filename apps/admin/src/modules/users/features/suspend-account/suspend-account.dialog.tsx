import { errorText } from "@/lib/error-text";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { SUSPENSION_REASON_LABELS, SUSPENSION_REASONS } from "../../shared/customer-labels";
import { useLiftSuspension, useSuspendAccount } from "./use-suspend-account";

/** Suspends an account by hand, with a reason its people see. UI only; see useSuspendAccount. */
export function SuspendAccountDialog({ accountId }: { accountId: string }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, done, reset } = useSuspendAccount(accountId);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="destructive">Suspend account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Suspend this account?</DialogTitle>
          <DialogDescription>
            Nobody can work in it until you lift the suspension. Its people see the reason and your message. They can still export or delete their data. The owner is emailed.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Suspended.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Controller
              control={form.control}
              name="reason"
              render={({ field }) => (
                <Field id="suspend-reason" label="Reason" hint="Shown to the customer, translated." error={errors.reason}>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...fieldAria("suspend-reason", { error: errors.reason })} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUSPENSION_REASONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {SUSPENSION_REASON_LABELS[reason]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <Field id="suspend-message" label="Message to the customer (optional)" hint="Shown as you write it. No internal notes. At most 500 characters." error={errors.message}>
              <Textarea {...fieldAria("suspend-message", { error: errors.message })} {...form.register("message")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" loading={pending}>
                Suspend
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Lifts the active suspension, after a confirmation. */
export function LiftSuspensionDialog({ accountId }: { accountId: string }) {
  const [open, setOpen] = useState(false);
  const { lift, pending, done, error, reset } = useLiftSuspension(accountId);

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Lift suspension</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Lift the suspension?</DialogTitle>
          <DialogDescription>The account works again at once. The owner is emailed.</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Lifted. The account works again.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            {error != null && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(error)}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button loading={pending} onClick={lift}>
                Lift suspension
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
