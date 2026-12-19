import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the calendar module (posts-and-calendar.md). Hooks and queries call these, never `api` directly. */

export type Post = components["schemas"]["PostDto"];
export type Posts = components["schemas"]["PostsDto"];
export type PostChannel = components["schemas"]["PostChannel"];
/** Every channel a post can go out on, in the order they are offered. Fails to compile when the API's list changes. */
export const POST_CHANNELS = Object.keys({ instagram: true, facebook: true, tiktok: true, linkedin: true } satisfies Record<PostChannel, true>) as PostChannel[];
export type SavePost = components["schemas"]["SavePostDto"];
export type PostPublish = components["schemas"]["PostPublishDto"];
export type PublishReason = components["schemas"]["PostPublishReason"];

/** The posts planned from `from` to `to` (ISO instants), earliest first. */
export async function listPosts(workspaceId: string, from: string, to: string, signal?: AbortSignal): Promise<Posts> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/posts", { params: { path: { workspaceId }, query: { from, to } }, signal }));
}

export async function savePost(workspaceId: string, postId: string, body: SavePost): Promise<Post> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/posts/{postId}", { params: { path: { workspaceId, postId } }, body }));
}

/** Sends a failed or missed post to its channel again, now. Answers the post as it stands after. */
export async function publishPost(workspaceId: string, postId: string): Promise<Post> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/posts/{postId}/publish", { params: { path: { workspaceId, postId } } }));
}

export async function removePost(workspaceId: string, postId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/posts/{postId}", { params: { path: { workspaceId, postId } } }));
}
