import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type BriefNumbers = components["schemas"]["BriefNumbersDto"];

/** How many workspaces are prepared, and how the brief shortcut did (workspace-brief.md). Counts only. */
export async function getBriefNumbers(signal?: AbortSignal): Promise<BriefNumbers> {
  return unwrap(await api.GET("/v1/admin/brief-numbers", { signal }));
}

export const briefNumbersQuery = queryOptions({
  queryKey: ["brief-numbers"],
  queryFn: ({ signal }) => getBriefNumbers(signal),
});
