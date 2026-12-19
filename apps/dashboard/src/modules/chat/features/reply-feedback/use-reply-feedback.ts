import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { conversationQuery } from "../../shared/chat-queries";
import {
  type ChatMessage,
  type ReplyFeedback,
  type ReplyFeedbackBody,
  rateReply,
} from "../../shared/chat.service";
import { reportSchema, type ReportValues, toReport } from "./reply-feedback.schema";

/**
 * A person's rating and report of one reply (output-feedback.md). The saved feedback is written
 * into the conversation already loaded, so the buttons show it at once. No markup.
 */
export function useReplyFeedback(
  workspaceId: string,
  conversationId: string,
  message: ChatMessage,
  onReported: () => void,
) {
  const queryClient = useQueryClient();
  const show = (feedback: ReplyFeedback) =>
    queryClient.setQueryData(conversationQuery(workspaceId, conversationId).queryKey, (old) =>
      old
        ? {
            ...old,
            messages: old.messages.map((m) => (m.id === message.id ? { ...m, feedback } : m)),
          }
        : old,
    );
  const form = useAppForm<ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      reason: message.feedback?.reportReason ?? (undefined as never),
      notes: message.feedback?.notes ?? "",
    },
  });
  const rate = useMutation({
    mutationFn: (body: ReplyFeedbackBody) => rateReply(workspaceId, message.id, body),
    onSuccess: show,
  });
  const report = useMutation({
    mutationFn: (values: ReportValues) => rateReply(workspaceId, message.id, toReport(values)),
    onSuccess: (feedback) => {
      show(feedback);
      onReported();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    rating: message.feedback?.rating ?? null,
    reported: !!message.feedback?.reportReason,
    rate: (rating: "good" | "not_good") => {
      if (rating !== message.feedback?.rating) rate.mutate({ rating });
    },
    rateError: rate.error,
    form,
    submit: form.handleSubmit((values) => report.mutate(values)),
    pending: rate.isPending || report.isPending,
    reset: () =>
      form.reset({
        reason: message.feedback?.reportReason ?? (undefined as never),
        notes: message.feedback?.notes ?? "",
      }),
  };
}
