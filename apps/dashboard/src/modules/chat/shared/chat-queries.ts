import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { waitingKey } from "@/lib/review/waiting-key";
import { getConversation, getSuggestions, getWaiting, listChats } from "./chat.service";

/** What waits for the person in the whole workspace: references, each read by its own card. */
export const waitingQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: waitingKey(workspaceId),
    queryFn: ({ signal }) => getWaiting(workspaceId, signal),
    staleTime: 0,
  });

/** What a new chat suggests: facts that change by the day, read when a new chat opens. */
export const suggestionsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "chat-suggestions"],
    queryFn: ({ signal }) => getSuggestions(workspaceId, signal),
    staleTime: 60_000,
  });

/** Every chat of the workspace that was read is under this key. */
export const conversationsKey = (workspaceId: string) => ["workspaces", workspaceId, "chat"] as const;

/** The chat's read, with its cache key: a chat with its messages. Read again each time it is opened: a reply goes on, and others write, while nobody looks. */
export const conversationQuery = (workspaceId: string, conversationId: string) =>
  queryOptions({
    queryKey: [...conversationsKey(workspaceId), conversationId],
    queryFn: ({ signal }) => getConversation(workspaceId, conversationId, signal),
    staleTime: 0,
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
