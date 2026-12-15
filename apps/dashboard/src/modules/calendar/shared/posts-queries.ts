import { queryOptions } from "@tanstack/react-query";
import { listPosts } from "./posts.service";

/** The cache key every read of a workspace's posts sits under: a saved or removed post refreshes them all. */
export const postsKey = (workspaceId: string) => ["workspaces", workspaceId, "posts"] as const;

/** A stretch of days of a workspace's posts. */
export const postsQuery = (workspaceId: string, from: string, to: string) =>
  queryOptions({
    queryKey: [...postsKey(workspaceId), from, to],
    queryFn: ({ signal }) => listPosts(workspaceId, from, to, signal),
    // Posts are stored when a campaign is created on another page: read again on every visit.
    staleTime: 0,
    // Turning the month keeps the last one on screen until the next arrives.
    placeholderData: (previous) => previous,
  });
