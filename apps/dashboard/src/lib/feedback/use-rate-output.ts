import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { myFeedbackQuery } from "./feedback-queries";
import { type FeedbackBody, type OutputFeedback, type OutputKind, rateOutput } from "./feedback.service";
import { reportSchema, type ReportValues, toReport } from "./rate-output.schema";

/**
 * A person's rating and report of one output (output-feedback.md). `given` is the rating the
 * screen already has (a chat's replies carry it); without it, it is read here. A saved rating is
 * shown at once and passed to `onSaved`. No markup.
 */
export function useRateOutput(workspaceId: string, kind: OutputKind, outputId: string, given: OutputFeedback | null | undefined, onSaved: ((feedback: OutputFeedback) => void) | undefined, onReported: () => void) {
  const queryClient = useQueryClient();
  const query = myFeedbackQuery(workspaceId, kind, outputId);
  const read = useQuery({ ...query, enabled: given === undefined });
  const current = given === undefined ? (read.data ?? null) : given;
  const show = (feedback: OutputFeedback) => {
    queryClient.setQueryData(query.queryKey, feedback);
    onSaved?.(feedback);
  };
  const formValues = () => ({ reason: current?.reportReason ?? (undefined as never), notes: current?.notes ?? "" });
  const form = useAppForm<ReportValues>({ resolver: zodResolver(reportSchema), defaultValues: formValues() });
  const rate = useMutation({ mutationFn: (body: FeedbackBody) => rateOutput(workspaceId, kind, outputId, body), onSuccess: show });
  const report = useMutation({
    mutationFn: (values: ReportValues) => rateOutput(workspaceId, kind, outputId, toReport(values)),
    onSuccess: (feedback) => {
      show(feedback);
      onReported();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    rating: current?.rating ?? null,
    reported: !!current?.reportReason,
    rate: (rating: "good" | "not_good") => {
      if (rating !== current?.rating) rate.mutate({ rating });
    },
    rateError: rate.error,
    form,
    submit: form.handleSubmit((values) => report.mutate(values)),
    pending: rate.isPending || report.isPending,
    reset: () => form.reset(formValues()),
  };
}
