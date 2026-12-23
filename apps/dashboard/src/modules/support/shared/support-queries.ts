/** The Help panel's reads (support-chat.md), shared by its features. */
import { queryOptions } from "@tanstack/react-query";
import { getMySupport, getSupportConversation } from "./support.service";

export const mySupportQuery = queryOptions({
  queryKey: ["support", "mine"],
  queryFn: ({ signal }) => getMySupport(signal),
});

export const supportConversationQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ["support", "conversation", conversationId],
    queryFn: ({ signal }) => getSupportConversation(conversationId, signal),
  });
