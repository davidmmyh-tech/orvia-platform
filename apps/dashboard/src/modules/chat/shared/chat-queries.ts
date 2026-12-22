import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getConversation, listChats } from "./chat.service";

/** The chat's read, with its cache key: a chat with its messages. */
export const conversationQuery = (workspaceId: string, conversationId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "chat", conversationId],
    queryFn: ({ signal }) => getConversation(workspaceId, conversationId, signal),
  });

/** Every list of the workspace's chats (any search) is under this key. */
export const chatsKey = (workspaceId: string) => ["workspaces", workspaceId, "chats"] as const;

/** The workspace's chats, a page at a time, newest first. */
export const chatsQuery = (workspaceId: string, q: string) =>
  infiniteQueryOptions({
    queryKey: [...chatsKey(workspaceId), q],
    queryFn: ({ signal, pageParam }) => listChats(workspaceId, { ...(q ? { q } : {}), ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
