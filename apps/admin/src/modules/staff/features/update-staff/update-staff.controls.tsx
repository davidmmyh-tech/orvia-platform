import { Button } from "@orvia/ui/ui/button";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
import type { StaffAccount } from "../../shared/staff-query";
import { useUpdateStaff } from "./use-update-staff";

/**
 * Change role, disable or enable. Not offered on your own row: the API refuses it too.
 * UI only; the change shows at once (see useUpdateStaff).
 */
export function UpdateStaffControls({ account }: { account: StaffAccount }) {
  const { t } = useT();
  const { nextRole, switchRole, toggleActive, error } = useUpdateStaff(account);

  return (
    <>
      {error && (
        <span role="alert" className="self-center text-sm font-semibold text-error">
          {t(errorKeyOf(error))}
        </span>
      )}
      <Button variant="outline" size="sm" onClick={switchRole}>
        {t(nextRole === "admin" ? "staff.makeAdmin" : "staff.makeEditor")}
      </Button>
      <Button variant={account.active ? "destructive" : "outline"} size="sm" onClick={toggleActive}>
        {t(account.active ? "staff.disable" : "staff.enable")}
      </Button>
    </>
  );
}
