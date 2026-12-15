import { queryOptions } from "@tanstack/react-query";
import { getPlan } from "./plan.service";

/** A campaign's plan, with its cache key (under the workspace's campaigns, so they are refreshed together). */
export const planQuery = (workspaceId: string, campaignId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "campaigns", campaignId, "plan"],
    queryFn: ({ signal }) => getPlan(workspaceId, campaignId, signal),
    // Whether the Strategist can be asked follows who is hired, which changes on another page: read again on every visit.
    staleTime: 0,
  });
