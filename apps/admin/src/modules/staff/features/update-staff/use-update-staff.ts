import { optimisticUpdate } from "@orvia/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";
import { staffListQuery, type StaffAccount } from "../../shared/staff-query";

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
    mutationFn: async (change: StaffChange) =>
      unwrap(
        await api.PATCH("/v1/staff/{staffId}", {
          params: { path: { staffId: account.id } },
          body: change,
        }),
      ),
    ...optimisticUpdate<StaffAccount[], StaffChange>({
      queryKey: staffListQuery.queryKey,
      apply: (list, change) => applyStaffChange(list, account.id, change),
    }),
  });

  return {
    nextRole: account.role === "admin" ? ("editor" as const) : ("admin" as const),
    switchRole: () => update.mutate({ role: account.role === "admin" ? "editor" : "admin" }),
    toggleActive: () => update.mutate({ active: !account.active }),
    error: update.error,
  };
}
