import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { deleteFeedback, feedbackItemQuery, feedbackKey, reviewFeedback, viewFeedbackRequest } from "../../shared/ai-feedback.service";
import { reviewSchema, type ReviewValues } from "./feedback-item.schema";

/**
 * One feedback item for staff (output-feedback.md): its output and notes, what was asked (read
 * only when staff ask, since each reading is recorded), the review, and deleting it. No markup.
 */
export function useFeedbackItem(feedbackId: string, onDeleted: () => void) {
  const item = useQuery(feedbackItemQuery(feedbackId));
  const form = useAppForm<ReviewValues>({ resolver: zodResolver(reviewSchema), values: { staffNote: item.data?.staffNote ?? "" } });
  const request = useMutation({ mutationFn: () => viewFeedbackRequest(feedbackId) });
  const review = useMutation({
    mutationFn: (values: ReviewValues) => reviewFeedback(feedbackId, values.staffNote || null),
    onSuccess: (next) => {
      queryClient.setQueryData(feedbackItemQuery(feedbackId).queryKey, next);
      void queryClient.invalidateQueries({ queryKey: [...feedbackKey, "list"] });
    },
    onError: (error) => form.setServerErrors(error),
  });
  const remove = useMutation({
    mutationFn: () => deleteFeedback(feedbackId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: feedbackKey });
      onDeleted();
    },
  });
  return {
    item,
    form,
    request: { show: () => request.mutate(), pending: request.isPending, shown: request.isSuccess, text: request.data ?? null, error: request.error },
    review: { submit: form.handleSubmit((values) => review.mutate(values)), pending: review.isPending, saved: review.isSuccess && !form.formState.isDirty },
    remove: { run: () => remove.mutate(), pending: remove.isPending, error: remove.error },
  };
}
