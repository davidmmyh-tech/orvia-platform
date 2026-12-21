import { queryOptions } from "@tanstack/react-query";
import { type Channel, listAccounts, readConnection, storeLinks, tiktokAudiences } from "./channels.service";

/** The cache key everything about a workspace's channels sits under. */
export const channelsKey = (workspaceId: string) => ["workspaces", workspaceId, "channels"] as const;

/** The workspace's connected accounts, and whether publishing is on. */
export const accountsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...channelsKey(workspaceId), "accounts"],
    queryFn: ({ signal }) => listAccounts(workspaceId, signal),
    // An account can lose its sign-in at any time: read again on every visit.
    staleTime: 0,
  });

/** Where connecting a channel stands, asked when the person comes back from its sign-in. Never cached: each ask may end the connection. */
export const connectionQuery = (workspaceId: string, channel: Channel) =>
  queryOptions({
    queryKey: [...channelsKey(workspaceId), "connection", channel],
    queryFn: ({ signal }) => readConnection(workspaceId, channel, signal),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

export const tiktokAudiencesQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...channelsKey(workspaceId), "tiktok-audiences"],
    queryFn: ({ signal }) => tiktokAudiences(workspaceId, signal),
    staleTime: 0,
  });

/** The store's links to copy. Read again on every visit: the store may have been published or taken down since. */
export const storeLinksQuery = (workspaceId: string, campaignId: string | null) =>
  queryOptions({
    queryKey: [...channelsKey(workspaceId), "store-links", campaignId],
    queryFn: ({ signal }) => storeLinks(workspaceId, campaignId, signal),
    staleTime: 0,
  });
