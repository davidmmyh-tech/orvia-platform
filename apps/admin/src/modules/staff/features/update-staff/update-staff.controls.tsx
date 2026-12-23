import { errorText } from "@/lib/error-text";
import { Button } from "@orvistra/ui/ui/button";
import type { StaffAccount } from "../../shared/staff-query";
import { STAFF_ROLE_LABELS } from "../../shared/staff-roles";
import { useUpdateStaff } from "./use-update-staff";

/**
 * Change role, disable or enable. Not offered on your own row: the API refuses it too.
 * UI only; the change shows at once (see useUpdateStaff).
 */
export function UpdateStaffControls({ account }: { account: StaffAccount }) {
  const { otherRoles, setRole, toggleActive, error } = useUpdateStaff(account);

  return (
    <>
      {error && (
        <span role="alert" className="self-center text-sm font-semibold text-error">
          {errorText(error)}
        </span>
      )}
      {otherRoles.map((role) => (
        <Button key={role} variant="outline" size="sm" onClick={() => setRole(role)}>
          Make {STAFF_ROLE_LABELS[role].toLowerCase()}
        </Button>
      ))}
      <Button variant={account.active ? "destructive" : "outline"} size="sm" onClick={toggleActive}>
        {(account.active ? "Disable" : "Enable")}
      </Button>
    </>
  );
}
