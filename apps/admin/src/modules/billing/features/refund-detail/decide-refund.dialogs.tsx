/** The dialogs that approve or reject a refund request (subscriptions-and-payments.md, Refunds). UI only. */
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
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
import { useState } from "react";
import { money } from "../../shared/billing-labels";
import type { RefundRequestDetail } from "../../shared/billing.service";
import { useApproveRefund, useRefuseRefund } from "./use-decide-refund";

/** Open state that cannot close while the decision is being sent, and starts clean each time. */
function openChange(setOpen: (open: boolean) => void, pending: boolean, reset: () => void) {
  return (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };
}

/** Approve: an amount up to what is left. Refunds through the provider, ends the subscription, emails the owner. */
export function ApproveRefundDialog({ request }: { request: RefundRequestDetail }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useApproveRefund(request.id, request.refundable, () => setOpen(false));
  const onOpenChange = openChange(setOpen, pending, reset);
  const { errors } = form.formState;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>Approve refund</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Approve this refund?</DialogTitle>
          <DialogDescription>
            {`The money goes back through ${request.payment.provider}${request.simulated ? " (test: no money moves)" : ""}. The subscription it paid for ends now, and the owner is emailed.`}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <TextField
            id="refund-amount"
            label={`Amount (${request.currency})`}
            hint={`At most ${money(request.refundable, request.currency)}.`}
            error={errors.amount}
            inputMode="decimal"
            autoComplete="off"
            {...form.register("amount")}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Refund
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Refuse: a reason for staff. The owner is told it was refused, not why. */
export function RefuseRefundDialog({ request }: { request: RefundRequestDetail }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useRefuseRefund(request.id, () => setOpen(false));
  const onOpenChange = openChange(setOpen, pending, reset);
  const { errors } = form.formState;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Refuse</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refuse this refund?</DialogTitle>
          <DialogDescription>
            Nothing else changes. The owner is emailed that it was refused; your reason stays with
            staff.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <Field id="refuse-reason" label="Reason (staff only)" error={errors.reason}>
            <Textarea
              {...fieldAria("refuse-reason", { error: errors.reason })}
              {...form.register("reason")}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              Refuse
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
