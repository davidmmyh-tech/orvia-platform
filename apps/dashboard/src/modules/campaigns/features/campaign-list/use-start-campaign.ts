import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { campaignsQuery } from "../../shared/campaigns-queries";
import { startCampaign } from "../../shared/campaigns.service";
import { startCampaignSchema, type StartCampaignValues } from "./start-campaign.schema";

/** Starts a campaign from a goal and opens it; a refusal shows in the form. No markup. */
export function useStartCampaign(workspaceId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useAppForm<StartCampaignValues>({
    resolver: zodResolver(startCampaignSchema),
    defaultValues: { goal: "" },
  });
  const start = useMutation({
    mutationFn: ({ goal }: StartCampaignValues) => startCampaign(workspaceId, goal),
    onSuccess: async (campaign) => {
      await queryClient.invalidateQueries({ queryKey: campaignsQuery(workspaceId).queryKey });
      await navigate({
        to: "/w/$workspaceId/campaigns/$campaignId",
        params: { workspaceId, campaignId: campaign.id },
      });
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => start.mutate(values)),
    pending: start.isPending,
    reset: () => {
      start.reset();
      form.reset({ goal: "" });
    },
  };
}
