import { queryOptions } from "@tanstack/react-query";
import { getConversation, listConversations } from "./chat.service";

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
