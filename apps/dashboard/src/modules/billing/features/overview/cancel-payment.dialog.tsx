import { errorKeyOf } from "@orvistra/api-client/form";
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
import type { UseMutationResult } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";

/**
 * Gives up on a first payment still waiting: says the payment page closes and nothing is charged,
 * then waits for the API. The plan page shows how it ended. UI only.
 */
export function CancelPaymentDialog({
  cancelPayment,
}: {
  cancelPayment: UseMutationResult<unknown, Error, void>;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && cancelPayment.isPending) return;
    if (next) cancelPayment.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("billing.cancelPayment")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("billing.cancelPayment.title")}</DialogTitle>
          <DialogDescription>{t("billing.cancelPayment.body")}</DialogDescription>
        </DialogHeader>
        {cancelPayment.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(cancelPayment.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("billing.cancelPayment.keep")}
          </Button>
          <Button
            variant="destructive"
            loading={cancelPayment.isPending}
            onClick={() => cancelPayment.mutate(undefined, { onSuccess: () => setOpen(false) })}
          >
            {t("billing.cancelPayment.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
