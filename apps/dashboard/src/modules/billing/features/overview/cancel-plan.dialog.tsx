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

/** Cancel at period end: says what ends and when, then waits for the API. UI only. */
export function CancelPlanDialog({
  packageName,
  endsOn,
  cancel,
}: {
  packageName: string;
  endsOn: string;
  cancel: UseMutationResult<unknown, Error, void>;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && cancel.isPending) return;
    if (next) cancel.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("billing.cancel")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("billing.cancel.title")}</DialogTitle>
          <DialogDescription>
            {t("billing.cancel.body", { package: packageName, date: endsOn })}
          </DialogDescription>
        </DialogHeader>
        {cancel.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(cancel.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            loading={cancel.isPending}
            onClick={() => cancel.mutate(undefined, { onSuccess: () => setOpen(false) })}
          >
            {t("billing.cancel.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
