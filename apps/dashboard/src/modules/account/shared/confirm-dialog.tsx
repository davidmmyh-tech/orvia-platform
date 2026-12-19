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
import { type ReactElement, useState } from "react";
import { useT } from "@/lib/i18n";

type Props = {
  trigger: ReactElement;
  title: string;
  description: string;
  confirmLabel: string;
  /** Runs the change; the dialog stays open, and cannot close, until it settles. */
  onConfirm: () => Promise<unknown>;
  pending: boolean;
  error: unknown;
  /** Clears the last error when the dialog opens again. */
  onReset: () => void;
};

/** A yes-or-cancel question before a change that waits for the API. Shows the refusal, if any. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending,
  error,
  onReset,
}: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) onReset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            loading={pending}
            onClick={() =>
              void onConfirm().then(
                () => setOpen(false),
                () => undefined,
              )
            }
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
