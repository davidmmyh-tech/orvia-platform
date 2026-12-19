import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type SocialNumbers = components["schemas"]["SocialNumbersDto"];
export type SocialPost = components["schemas"]["SocialPostDto"];
export type PublishState = components["schemas"]["PostPublishState"];
export type PublishReason = components["schemas"]["PostPublishReason"];
export type Channel = components["schemas"]["PostChannel"];

/** Social publishing (social-publishing.md): numbers, and the posts that need someone. Never a post's text or an account's handle. */
export async function getSocialNumbers(signal?: AbortSignal): Promise<SocialNumbers> {
  return unwrap(await api.GET("/v1/admin/social", { signal }));
}

/** Sends a failed or missed post to its channel again, now. */
export async function retrySocialPost(postId: string): Promise<SocialNumbers> {
  return unwrap(await api.POST("/v1/admin/social/posts/{postId}/retry", { params: { path: { postId } } }));
}

export const socialNumbersQuery = queryOptions({
  queryKey: ["social-numbers"],
  queryFn: ({ signal }) => getSocialNumbers(signal),
});
