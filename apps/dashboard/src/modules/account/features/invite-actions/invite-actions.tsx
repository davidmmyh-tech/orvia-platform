import { errorKeyOf } from "@orvistra/api-client/form";
import { TableAction, TableActions } from "@orvistra/ui/ui/table";
import { useMutation } from "@tanstack/react-query";
import { Send, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { refreshAccount } from "../../shared/account-queries";
import { type Invite, resendInvite, revokeInvite } from "../../shared/account.service";
import { ConfirmDialog } from "../../shared/confirm-dialog";

/** Send again (waits, then says so) and Revoke (asks first) for one invite row. */
export function InviteActions({ accountId, invite }: { accountId: string; invite: Invite }) {
  const { t } = useT();
  const resend = useMutation({
    mutationFn: () => resendInvite(accountId, invite.id),
    onSuccess: () => refreshAccount(accountId),
  });
  const revoke = useMutation({
    mutationFn: () => revokeInvite(accountId, invite.id),
    onSuccess: () => refreshAccount(accountId),
  });

  return (
    <div className="flex flex-col items-end gap-1">
      <TableActions>
        <TableAction
          label={t("account.inviteActions.resend", { email: invite.email })}
          disabled={resend.isPending}
          onClick={() => resend.mutate()}
        >
          <Send aria-hidden className="rtl:-scale-x-100" />
        </TableAction>
        <ConfirmDialog
          trigger={
            <TableAction
              label={t("account.inviteActions.revoke", { email: invite.email })}
              tone="negative"
            >
              <X aria-hidden />
            </TableAction>
          }
          title={t("account.inviteActions.revokeTitle", { email: invite.email })}
          description={t("account.inviteActions.revokeDescription")}
          confirmLabel={t("account.inviteActions.revokeSubmit")}
          onConfirm={() => revoke.mutateAsync()}
          pending={revoke.isPending}
          error={revoke.error}
          onReset={revoke.reset}
        />
      </TableActions>
      <span role="status" className="text-[13px]">
        {resend.isSuccess && (
          <span className="text-muted-foreground">{t("account.inviteActions.resent")}</span>
        )}
        {resend.error != null && (
          <span className="font-semibold text-error">{t(errorKeyOf(resend.error))}</span>
        )}
      </span>
    </div>
  );
}
