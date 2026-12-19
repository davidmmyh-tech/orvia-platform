import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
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
import { useT } from "@/lib/i18n";
import { useRefund } from "./use-refund";

/** Request a refund: a reason, then a note that staff decide. Cannot close while it waits. UI only; see useRefund. */
export function RefundDialog({ accountId, paymentId }: { accountId: string; paymentId: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, sent, reset, done } = useRefund(accountId, paymentId);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    else void done();
    setOpen(next);
  };
  const error = form.formState.errors.reason;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("billing.refund.open")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("billing.refund.title")}</DialogTitle>
          <DialogDescription>{t("billing.refund.description")}</DialogDescription>
        </DialogHeader>
        {sent ? (
          <>
            <Alert variant="success">
              <AlertDescription>{t("billing.refund.sent")}</AlertDescription>
            </Alert>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={form.formState.errors.root} />
            <Field id="refund-reason" label={t("billing.refund.reason")} error={error}>
              <Textarea
                rows={4}
                {...fieldAria("refund-reason", { error })}
                {...form.register("reason")}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" loading={pending}>
                {t("billing.refund.send")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
