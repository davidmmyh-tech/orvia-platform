import { TableAction } from "@orvistra/ui/ui/table";
import { useMutation } from "@tanstack/react-query";
import { UserMinus } from "lucide-react";
import { useT } from "@/lib/i18n";
import { refreshAccount } from "../../shared/account-queries";
import { type Member, removeMember } from "../../shared/account.service";
import { ConfirmDialog } from "../../shared/confirm-dialog";

/** Removes a member after asking. Waits for the API: it ends someone's access. */
export function RemoveMemberDialog({ accountId, member }: { accountId: string; member: Member }) {
  const { t } = useT();
  const remove = useMutation({
    mutationFn: () => removeMember(accountId, member.id),
    onSuccess: () => refreshAccount(accountId),
  });
  return (
    <ConfirmDialog
      trigger={
        <TableAction label={t("account.remove.open", { name: member.name })} tone="negative">
          <UserMinus aria-hidden />
        </TableAction>
      }
      title={t("account.remove.title", { name: member.name })}
      description={t("account.remove.description")}
      confirmLabel={t("account.remove.submit")}
      onConfirm={() => remove.mutateAsync()}
      pending={remove.isPending}
      error={remove.error}
      onReset={remove.reset}
    />
  );
}
