import { errorKeyOf } from "@orvistra/api-client/form";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import type { Member } from "../../shared/account.service";
import { useMemberRole } from "./use-member-role";

/** The owner's role switch on an admin's or member's row. UI only; the change shows at once (see useMemberRole). */
export function MemberRoleButton({ accountId, member }: { accountId: string; member: Member }) {
  const { t } = useT();
  const { next, switchRole, error } = useMemberRole(accountId, member);
  return (
    <>
      {error != null && (
        <span role="alert" className="self-center text-sm font-semibold text-error">
          {t(errorKeyOf(error))}
        </span>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={switchRole}
        aria-label={t(
          next === "admin" ? "account.role.makeAdminLabel" : "account.role.makeMemberLabel",
          { name: member.name },
        )}
      >
        {t(next === "admin" ? "account.role.makeAdmin" : "account.role.makeMember")}
      </Button>
    </>
  );
}
