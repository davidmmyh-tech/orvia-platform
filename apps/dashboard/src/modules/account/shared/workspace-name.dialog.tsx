import { FormError, TextField } from "@orvistra/ui/app/form-field";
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
import { type ReactElement, useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { useWorkspaceName } from "./use-workspace-name";

type Props = {
  trigger: ReactElement;
  title: string;
  description?: string;
  submitLabel: string;
  initialName: string;
  /** Saves the name; the dialog waits for it, then closes. */
  save: (name: string) => Promise<unknown>;
  /** Controlled from outside (the add dialog follows the page's `?add`); open state is local otherwise. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** One name field in a dialog: adding and renaming a workspace. UI only; see useWorkspaceName. */
export function WorkspaceNameDialog({
  trigger,
  title,
  description,
  submitLabel,
  initialName,
  save,
  ...controlled
}: Props) {
  const { t } = useT();
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlled.open ?? localOpen;
  const setOpen = controlled.onOpenChange ?? setLocalOpen;
  const { form, submit, pending, reset } = useWorkspaceName(initialName, save, () =>
    setOpen(false),
  );

  // Opened from outside (a link to ?add): start from an empty form, as the trigger would.
  useEffect(() => {
    if (open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, [open]);

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={form.formState.errors.root} />
          <TextField
            id="workspace-name"
            label={t("account.workspaces.name")}
            error={form.formState.errors.name}
            autoComplete="off"
            {...form.register("name")}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
