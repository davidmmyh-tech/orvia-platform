import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { campaignQuery } from "../../shared/campaigns-queries";
import { type Campaign, correctSummary } from "../../shared/campaigns.service";
import { summarySchema, type SummaryValues, wordCount } from "./summary.schema";

/** Correcting a campaign's working summary: the form, and saving it. No markup. */
export function useSummary(workspaceId: string, campaign: Campaign, onSaved: () => void) {
  const queryClient = useQueryClient();
  const form = useAppForm<SummaryValues>({
    resolver: zodResolver(summarySchema),
    defaultValues: { summary: campaign.summary },
  });
  const save = useMutation({
    mutationFn: ({ summary }: SummaryValues) => correctSummary(workspaceId, campaign.id, summary),
    onSuccess: (saved) => {
      queryClient.setQueryData(campaignQuery(workspaceId, campaign.id).queryKey, saved);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    /** The words written so far, for the counter. */
    words: wordCount(form.watch("summary")),
    /** Starts over from what is saved (the dialog opened, or editing was left). */
    reset: () => {
      save.reset();
      form.reset({ summary: campaign.summary });
    },
  };
}
