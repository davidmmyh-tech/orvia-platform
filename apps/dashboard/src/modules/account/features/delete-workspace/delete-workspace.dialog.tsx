import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Button } from "@orvia/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvia/ui/ui/dialog";
import { TableAction } from "@orvia/ui/ui/table";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Workspace } from "../../shared/account.service";
import { useDeleteWorkspace } from "./use-delete-workspace";

/** UI only; see useDeleteWorkspace. Waits for the API: it deletes work. */
export function DeleteWorkspaceDialog({ workspace }: { workspace: Workspace }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useDeleteWorkspace(workspace, () => setOpen(false));
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <TableAction label={t("account.delete.open", { name: workspace.name })} tone="negative">
          <Trash2 aria-hidden />
        </TableAction>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("account.delete.title", { name: workspace.name })}</DialogTitle>
          <DialogDescription>{t("account.delete.description")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <TextField
            id={`delete-password-${workspace.id}`}
            label={t("account.delete.password")}
            error={errors.password}
            type="password"
            autoComplete="current-password"
            dir="ltr"
            {...form.register("password")}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              {t("account.delete.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
