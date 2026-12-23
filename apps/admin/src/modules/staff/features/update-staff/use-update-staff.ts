import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { staffListQuery } from "../../shared/staff-query";
import { type StaffAccount, updateStaff } from "../../shared/staff.service";
import { STAFF_ROLES } from "../../shared/staff-roles";

type StaffRole = StaffAccount["role"];

export type StaffChange = { role?: StaffAccount["role"]; active?: boolean };

/** The list with one account changed, as it will be once saved. Pure. */
export function applyStaffChange(
  list: StaffAccount[],
  id: string,
  change: StaffChange,
): StaffAccount[] {
  return list.map((account) => (account.id === id ? { ...account, ...change } : account));
}

/**
 * Role switch and enable/disable for one account: the list shows the change at once,
 * goes back if the API refuses, and refetches when done.
 */
export function useUpdateStaff(account: StaffAccount) {
  const update = useMutation({
    mutationFn: (change: StaffChange) => updateStaff(account.id, change),
    ...optimisticUpdate<StaffAccount[], StaffChange>({
      queryKey: staffListQuery.queryKey,
      apply: (list, change) => applyStaffChange(list, account.id, change),
    }),
  });

  return {
    /** The roles the account can be given: every one but its own. */
    otherRoles: STAFF_ROLES.filter((role) => role !== account.role),
    setRole: (role: StaffRole) => update.mutate({ role }),
    toggleActive: () => update.mutate({ active: !account.active }),
    error: update.error,
  };
}
