import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { type Channel, listCampaigns, listPosts, type PostSort, readAudience, readCampaign, readComments, readOverview, readOwnPost, readPatterns, readPost, type Scope, type SortOrder } from "./analytics.service";

/** The cache key everything about a workspace's analytics sits under. */
export const analyticsKey = (workspaceId: string) => ["workspaces", workspaceId, "analytics"] as const;

/** The worker reads a channel every few hours at most: an answer is good for a minute, and is read again on the next visit. */
const FRESH_MS = 60_000;

export const overviewQuery = (workspaceId: string, scope: Scope) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "overview", scope], queryFn: ({ signal }) => readOverview(workspaceId, scope, signal), staleTime: FRESH_MS });

export const patternsQuery = (workspaceId: string, scope: Scope, utcOffsetMinutes: number) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "patterns", scope, utcOffsetMinutes], queryFn: ({ signal }) => readPatterns(workspaceId, scope, utcOffsetMinutes, signal), staleTime: FRESH_MS });

export const postsQuery = (workspaceId: string, filter: Scope & { campaignId?: string; sort: PostSort; order: SortOrder }) =>
  infiniteQueryOptions({
    queryKey: [...analyticsKey(workspaceId), "posts", filter],
    queryFn: ({ pageParam, signal }) => listPosts(workspaceId, { ...filter, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: FRESH_MS,
  });

export const postQuery = (workspaceId: string, channelPostId: string) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "post", channelPostId], queryFn: ({ signal }) => readPost(workspaceId, channelPostId, signal), staleTime: FRESH_MS, retry: false });

/** A post of ours by its own id (the calendar). Not found is an answer: it did not go out, or was not read yet. */
export const ownPostQuery = (workspaceId: string, postId: string) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "own-post", postId], queryFn: ({ signal }) => readOwnPost(workspaceId, postId, signal), staleTime: FRESH_MS, retry: false });

/** Read from the channel each time: the API holds an answer for ten minutes, so asking again is cheap. */
export const commentsQuery = (workspaceId: string, channelPostId: string) =>
  infiniteQueryOptions({
    queryKey: [...analyticsKey(workspaceId), "comments", channelPostId],
    queryFn: ({ pageParam, signal }) => readComments(workspaceId, channelPostId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: FRESH_MS,
    retry: false,
  });

export const audienceQuery = (workspaceId: string, channel: Channel) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "audience", channel], queryFn: ({ signal }) => readAudience(workspaceId, channel, signal), staleTime: FRESH_MS });

export const campaignsQuery = (workspaceId: string, scope: Scope) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "campaigns", scope], queryFn: ({ signal }) => listCampaigns(workspaceId, scope, signal), staleTime: FRESH_MS });

export const campaignQuery = (workspaceId: string, campaignId: string) =>
  queryOptions({ queryKey: [...analyticsKey(workspaceId), "campaign", campaignId], queryFn: ({ signal }) => readCampaign(workspaceId, campaignId, signal), staleTime: FRESH_MS, retry: false });
