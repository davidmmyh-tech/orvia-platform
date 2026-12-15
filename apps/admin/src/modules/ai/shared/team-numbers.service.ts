import type { components } from "@orvia/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type TeamNumbers = components["schemas"]["TeamNumbersDto"];
export type RoleId = components["schemas"]["RoleId"];

/** How many workspaces hired a team, and each role (team-roles.md). Counts only. */
export async function getTeamNumbers(signal?: AbortSignal): Promise<TeamNumbers> {
  return unwrap(await api.GET("/v1/admin/team-numbers", { signal }));
}

export const teamNumbersQuery = queryOptions({
  queryKey: ["team-numbers"],
  queryFn: ({ signal }) => getTeamNumbers(signal),
});
