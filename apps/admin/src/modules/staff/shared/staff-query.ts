/** The staff list's read with its cache key, read again after any change. */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { listStaff } from "./staff.service";

export type { StaffAccount } from "./staff.service";

export const staffListQuery = queryOptions({
  queryKey: ["staff", "list"],
  queryFn: ({ signal }) => listStaff(signal),
});

/** After any change, show the list as the API has it. */
export const refreshStaffList = () =>
  queryClient.invalidateQueries({ queryKey: staffListQuery.queryKey });
