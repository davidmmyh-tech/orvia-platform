import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvia/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { postsKey, postsQuery } from "../../shared/posts-queries";
import { type Post, type PostChannel, removePost, savePost } from "../../shared/posts.service";
import { instantOf, type Month, partsOf, rangeOf } from "./calendar-rules";
import { hashtagList, NO_CHANNEL, postSchema, type PostValues } from "./post.schema";

/** A month of a workspace's posts (posts-and-calendar.md): what is planned in the weeks shown. No markup. */
export function useCalendar(workspaceId: string, month: Month, weekStart: number) {
  const { from, to } = rangeOf(month, weekStart);
  return useQuery(postsQuery(workspaceId, from, to));
}

/** One post's form: its channel, its parts, its day and time; saving it, and removing it. Either refreshes every month read. No markup. */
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
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    saving: save.isPending,
    remove: () => remove.mutate(),
    removing: remove.isPending,
    /** An errorCode to show, when removing failed. */
    removeError: remove.error ? (remove.error instanceof ApiError ? remove.error.errorCode : "unknown") : null,
  };
}
