import { queryOptions } from "@tanstack/react-query";
import { getConversation } from "./chat.service";

/** The chat's read, with its cache key: a campaign's chat with its messages. */
export const conversationQuery = (workspaceId: string, conversationId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "chat", conversationId],
    queryFn: ({ signal }) => getConversation(workspaceId, conversationId, signal),
  });
