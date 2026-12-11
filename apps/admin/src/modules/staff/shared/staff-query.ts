import type { components } from "@orvia/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, queryClient, unwrap } from "@/lib/api";

export type StaffAccount = components["schemas"]["StaffAccountDto"];

export const staffListQuery = queryOptions({
  queryKey: ["staff", "list"],
  queryFn: async ({ signal }) => unwrap(await api.GET("/v1/staff", { signal })),
});

/** After any change, show the list as the API has it. */
export const refreshStaffList = () =>
  queryClient.invalidateQueries({ queryKey: staffListQuery.queryKey });
