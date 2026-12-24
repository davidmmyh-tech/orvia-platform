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
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useRemoveDomain } from "./use-own-domain";

/** Lets the domain go after a confirmation. The card changes when it is done. UI only. */
export function RemoveDomainDialog({
  workspaceId,
  hostname,
}: {
  workspaceId: string;
  hostname: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const remove = useRemoveDomain(workspaceId);
  const onOpenChange = (next: boolean) => {
    if (remove.isPending) return;
    setOpen(next);
    if (!next) remove.reset();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost">{t("domain.remove")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("domain.remove.title", { domain: hostname })}</DialogTitle>
          <DialogDescription>{t("domain.remove.description")}</DialogDescription>
        </DialogHeader>
        {remove.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(remove.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={remove.isPending}
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" loading={remove.isPending} onClick={() => remove.mutate()}>
            {t("domain.remove.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
