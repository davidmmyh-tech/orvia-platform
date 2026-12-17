import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { analyticsKey, audienceQuery, campaignsQuery, overviewQuery, patternsQuery, postsQuery } from "../../shared/analytics-queries";
import { type Channel, importAgain, type PostSort, refresh, type Scope, type SortOrder } from "../../shared/analytics.service";
import { codeOf } from "../../shared/parts";

/**
 * The analytics page's data (social-analytics.md, Actions): the overview every part of the page
 * reads its channels from, asking for a refresh, and asking for a failed history again. A change
 * of period keeps the last answer on screen until the next one arrives. No markup.
 */
export function useAnalytics(workspaceId: string, scope: Scope) {
  const queryClient = useQueryClient();
  const overview = useQuery({ ...overviewQuery(workspaceId, scope), placeholderData: keepPreviousData });
  const changed = () => queryClient.invalidateQueries({ queryKey: analyticsKey(workspaceId) });
  const refreshing = useMutation({ mutationFn: () => refresh(workspaceId), onSuccess: changed });
  const importing = useMutation({ mutationFn: (channel: Channel) => importAgain(workspaceId, channel), onSuccess: changed });
  return {
    overview,
    refresh: () => refreshing.mutate(),
    refreshing: refreshing.isPending,
    /** Asked for in this visit: the worker reads the channels within a minute. */
    refreshed: refreshing.isSuccess,
    refreshError: refreshing.error ? codeOf(refreshing.error) : null,
    importAgain: (channel: Channel) => importing.mutate(channel),
    importingChannel: importing.isPending ? (importing.variables ?? null) : null,
    importError: importing.error ? codeOf(importing.error) : null,
  };
}

/** When posts do best and what kind, in the person's own time. */
export function usePatterns(workspaceId: string, scope: Scope) {
  // Minutes ahead of UTC, as the API asks for it (the browser counts the other way).
  const utcOffsetMinutes = -new Date().getTimezoneOffset();
  return useQuery({ ...patternsQuery(workspaceId, scope, utcOffsetMinutes), placeholderData: keepPreviousData });
}

/** The period's posts, a page at a time, sorted by the column chosen: the API sorts, the table only says how. */
export function usePosts(workspaceId: string, scope: Scope) {
  const [sort, setSort] = useState<{ by: PostSort; order: SortOrder }>({ by: "published", order: "desc" });
  const [campaignId, setCampaignId] = useState<string | undefined>(undefined);
  const posts = useInfiniteQuery({ ...postsQuery(workspaceId, { ...scope, campaignId, sort: sort.by, order: sort.order }), placeholderData: keepPreviousData });
  const campaigns = useQuery(campaignsQuery(workspaceId, scope));
  return {
    posts,
    items: posts.data?.pages.flatMap((page) => page.items) ?? [],
    total: posts.data?.pages[0]?.total ?? 0,
    sort,
    /** The same column again turns the order round; another column starts from its highest. */
    sortBy: (by: PostSort) => setSort((now) => ({ by, order: now.by === by && now.order === "desc" ? "asc" : "desc" })),
    campaignId,
    setCampaignId,
    campaigns: campaigns.data?.campaigns ?? [],
  };
}

export const useAudience = (workspaceId: string, channel: Channel | null) => useQuery({ ...audienceQuery(workspaceId, channel ?? "instagram"), enabled: channel !== null });

export const useCampaigns = (workspaceId: string, scope: Scope) => useQuery({ ...campaignsQuery(workspaceId, scope), placeholderData: keepPreviousData });
