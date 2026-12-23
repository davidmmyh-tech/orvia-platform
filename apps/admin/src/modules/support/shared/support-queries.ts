/** The admin's support reads (support-chat.md), shared by its features; the live connection reads them all again. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getSupportConversation, getSupportHours, getSupportNumbers, listAnswering, listSupport, type SupportFilter } from "./support.service";

export const SUPPORT_KEY = ["support"] as const;

export const supportListQuery = (filter: SupportFilter) =>
  infiniteQueryOptions({
    queryKey: [...SUPPORT_KEY, "list", filter],
    queryFn: ({ pageParam, signal }) => listSupport(filter, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const supportConversationQuery = (conversationId: string) =>
  queryOptions({ queryKey: [...SUPPORT_KEY, "conversation", conversationId], queryFn: ({ signal }) => getSupportConversation(conversationId, signal) });

export const answeringQuery = queryOptions({ queryKey: [...SUPPORT_KEY, "staff"], queryFn: ({ signal }) => listAnswering(signal) });

export const supportHoursQuery = queryOptions({ queryKey: [...SUPPORT_KEY, "hours"], queryFn: ({ signal }) => getSupportHours(signal) });

export const supportNumbersQuery = queryOptions({ queryKey: [...SUPPORT_KEY, "numbers"], queryFn: ({ signal }) => getSupportNumbers(signal) });
