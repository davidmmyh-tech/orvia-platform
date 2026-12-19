import { errorText } from "@/lib/error-text";
import { Button } from "@orvistra/ui/ui/button";
import type { StaffAccount } from "../../shared/staff-query";
import { useUpdateStaff } from "./use-update-staff";

/**
 * Change role, disable or enable. Not offered on your own row: the API refuses it too.
 * UI only; the change shows at once (see useUpdateStaff).
 */
export function UpdateStaffControls({ account }: { account: StaffAccount }) {
  const { nextRole, switchRole, toggleActive, error } = useUpdateStaff(account);

  return (
    <>
      {error && (
        <span role="alert" className="self-center text-sm font-semibold text-error">
          {errorText(error)}
        </span>
      )}
      <Button variant="outline" size="sm" onClick={switchRole}>
        {(nextRole === "admin" ? "Make admin" : "Make editor")}
      </Button>
      <Button variant={account.active ? "destructive" : "outline"} size="sm" onClick={toggleActive}>
        {(account.active ? "Disable" : "Enable")}
      </Button>
    </>
  );
}
