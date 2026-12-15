import { queryOptions } from "@tanstack/react-query";
import { getConversation, listConversations } from "./chat.service";

/** The chat's reads, with their cache keys: a workspace's conversations, and one conversation with its messages. */
export const conversationsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "chat"],
    queryFn: ({ signal }) => listConversations(workspaceId, signal),
  });

export const conversationQuery = (workspaceId: string, conversationId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "chat", conversationId],
    queryFn: ({ signal }) => getConversation(workspaceId, conversationId, signal),
  });
