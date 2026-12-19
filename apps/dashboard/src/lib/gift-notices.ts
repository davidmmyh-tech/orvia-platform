import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "./api";

export type Gift = components["schemas"]["GiftDto"];

/** The gifts this person has not been shown yet (gifts.md). The account's owner and admins only. */
export async function getGiftNotices(accountId: string, signal?: AbortSignal): Promise<Gift[]> {
  return unwrap(await api.GET("/v1/accounts/{accountId}/gift-notices", { params: { path: { accountId } }, signal })).gifts;
}

/** This person has seen every gift notice of the account: they are not shown again. */
export async function markGiftNoticesSeen(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/accounts/{accountId}/gift-notices/seen", { params: { path: { accountId } } }));
}

export const giftNoticesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["gift-notices", accountId],
    queryFn: ({ signal }) => getGiftNotices(accountId, signal),
    // Asked once when the account opens; a gift given meanwhile shows on the next visit.
    staleTime: Infinity,
    retry: false,
  });
