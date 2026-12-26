import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { postsKey, postsQuery } from "../../shared/posts-queries";
import { type Post, type PostChannel, type Posts, publishPost, removePost, savePost } from "../../shared/posts.service";
import { instantOf, type Month, partsOf, rangeOf } from "./calendar-rules";
import { hashtagList, NO_CHANNEL, postSchema, type PostValues } from "./post.schema";

/** A month of a workspace's posts (posts-and-calendar.md): what is planned in the weeks shown. No markup. */
export function useCalendar(workspaceId: string, month: Month, weekStart: number) {
  const { from, to } = rangeOf(month, weekStart);
  return useQuery(postsQuery(workspaceId, from, to));
}

/** A post standing at another instant, in a month's list. Pure. */
export const withMoved = (list: Posts, move: { post: Post; scheduledAt: string }): Posts => ({ ...list, posts: list.posts.map((post) => (post.id === move.post.id ? { ...post, scheduledAt: move.scheduledAt } : post)) });

/**
 * Moving a post to another day by dragging it (posts-and-calendar.md, The calendar): it stands on
 * its new day at once, and goes back when the API refuses. The month is read again after, so a
 * failed or missed post shows as scheduled again. No markup.
 */
export function useMovePost(workspaceId: string, month: Month, weekStart: number) {
  const { from, to } = rangeOf(month, weekStart);
  const move = useMutation({
    mutationFn: ({ post, scheduledAt }: { post: Post; scheduledAt: string }) => savePost(workspaceId, post.id, { channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, scheduledAt }),
    ...optimisticUpdate<Posts, { post: Post; scheduledAt: string }>({ queryKey: postsQuery(workspaceId, from, to).queryKey, apply: withMoved }),
  });
  return {
    move: (post: Post, scheduledAt: string) => move.mutate({ post, scheduledAt }),
    /** An errorCode to show, when the last move was refused. */
    moveError: move.error ? (move.error instanceof ApiError ? move.error.errorCode : "unknown") : null,
    clearMoveError: move.reset,
  };
}

/**
 * One post's form: its channel, its parts, its day and time; saving it, removing it, sending it
 * again when it did not go out, and taking its video off or putting it back (at once, with the
 * post as it is stored, so what is typed in the form is neither sent nor lost). Each refreshes
 * every month read. No markup.
 */
export function usePostForm(workspaceId: string, post: Post, onDone: () => void) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: postsKey(workspaceId) });
  const form = useAppForm<PostValues>({ resolver: zodResolver(postSchema), defaultValues: { channel: post.channel ?? NO_CHANNEL, caption: post.caption, callToAction: post.callToAction ?? "", hashtags: post.hashtags.map((tag) => `#${tag}`).join(" "), ...partsOf(post.scheduledAt) },
  });
  const save = useMutation({
    mutationFn: (values: PostValues) =>
      savePost(workspaceId, post.id, {
        channel: values.channel === NO_CHANNEL ? null : (values.channel as PostChannel),
        caption: values.caption,
        callToAction: values.callToAction || null,
        hashtags: hashtagList(values.hashtags),
        scheduledAt: instantOf(values.day, values.time),
      }),
    onSuccess: async () => {
      await refresh();
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  const remove = useMutation({
    mutationFn: () => removePost(workspaceId, post.id),
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });
  // The post stays open: it shows what became of the send.
  const send = useMutation({ mutationFn: () => publishPost(workspaceId, post.id), onSettled: refresh });
  // The post stays open here too: it then shows the picture that goes out, or the video again.
  const video = useMutation({ mutationFn: (on: boolean) => savePost(workspaceId, post.id, { channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, scheduledAt: post.scheduledAt, video: on }), onSuccess: refresh });
  return {
    setVideo: (on: boolean) => video.mutate(on),
    settingVideo: video.isPending,
    /** An errorCode to show, when the video was not taken off or put back. */
    videoError: video.error ? (video.error instanceof ApiError ? video.error.errorCode : "unknown") : null,
    sendAgain: () => send.mutate(),
    sending: send.isPending,
    /** An errorCode to show, when sending again was refused. */
    sendError: send.error ? (send.error instanceof ApiError ? send.error.errorCode : "unknown") : null,
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    saving: save.isPending,
    remove: () => remove.mutate(),
    removing: remove.isPending,
    /** An errorCode to show, when removing failed. */
    removeError: remove.error ? (remove.error instanceof ApiError ? remove.error.errorCode : "unknown") : null,
  };
}
