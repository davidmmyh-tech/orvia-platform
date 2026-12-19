import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type SocialAnalytics = components["schemas"]["SocialAnalyticsDto"];
export type FailedHistory = components["schemas"]["FailedHistoryDto"];
export type HistoryState = components["schemas"]["SocialHistoryState"];

/** Social analytics (social-analytics.md): numbers, and the histories that failed. Never a post's text or an account's handle. */
export async function getSocialAnalytics(signal?: AbortSignal): Promise<SocialAnalytics> {
  return unwrap(await api.GET("/v1/admin/social/analytics", { signal }));
}

/** Brings a channel account's failed history in again, from the first try. */
export async function importHistoryAgain(socialAccountId: string): Promise<SocialAnalytics> {
  return unwrap(await api.POST("/v1/admin/social/analytics/accounts/{accountId}/import", { params: { path: { accountId: socialAccountId } } }));
}

export const socialAnalyticsQuery = queryOptions({
  queryKey: ["social-analytics"],
  queryFn: ({ signal }) => getSocialAnalytics(signal),
});
