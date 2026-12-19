import { FormError } from "@orvistra/ui/app/form-field";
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
import { TableAction } from "@orvistra/ui/ui/table";
import { LayoutGrid } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { Member } from "../../shared/account.service";
import { WorkspaceCheckboxes } from "../../shared/workspace-checkboxes";
import { useMemberAccess } from "./use-member-access";

/** UI only; see useMemberAccess. */
export function MemberAccessDialog({
  accountId,
  member,
  workspaces,
}: {
  accountId: string;
  member: Member;
  workspaces: { id: string; name: string }[];
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useMemberAccess(accountId, member, () => setOpen(false));
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <TableAction label={t("account.access.open", { name: member.name })}>
          <LayoutGrid aria-hidden />
        </TableAction>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("account.access.title", { name: member.name })}</DialogTitle>
          <DialogDescription>{t("account.access.description")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <Controller
            control={form.control}
            name="workspaceIds"
            render={({ field }) => (
              <WorkspaceCheckboxes
                id={`access-${member.id}`}
                legend={t("account.members.column.workspaces")}
                workspaces={workspaces}
                value={field.value}
                onChange={field.onChange}
                error={errors.workspaceIds}
              />
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("account.access.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
