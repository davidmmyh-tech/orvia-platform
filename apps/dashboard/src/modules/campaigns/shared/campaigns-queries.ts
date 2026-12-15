import { queryOptions } from "@tanstack/react-query";
import { getCampaign, listCampaigns } from "./campaigns.service";

/** The campaigns' reads, with their cache keys: a workspace's campaigns, and one of them. */
export const campaignsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "campaigns"],
    queryFn: ({ signal }) => listCampaigns(workspaceId, signal),
    // Read again each time a page opens it: whether a campaign can start depends on the brief and
    // on settings that other pages and staff change.
    staleTime: 0,
  });

export const campaignQuery = (workspaceId: string, campaignId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "campaigns", campaignId],
    queryFn: ({ signal }) => getCampaign(workspaceId, campaignId, signal),
  });
