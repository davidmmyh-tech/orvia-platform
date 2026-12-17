import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { commentsQuery, postQuery } from "../../shared/analytics-queries";

/** One post's page (social-analytics.md, The pages): the post, and its comments on their own, so a channel that does not answer leaves the rest of the page standing. No markup. */
export function usePost(workspaceId: string, channelPostId: string) {
  const post = useQuery(postQuery(workspaceId, channelPostId));
  const comments = useInfiniteQuery({ ...commentsQuery(workspaceId, channelPostId), enabled: post.isSuccess });
  return {
    post,
    comments,
    commentItems: comments.data?.pages.flatMap((page) => page.items) ?? [],
    /** What the first answer said: the channel gives comments, or it does not. */
    commentsState: comments.data?.pages[0]?.state ?? null,
  };
}
