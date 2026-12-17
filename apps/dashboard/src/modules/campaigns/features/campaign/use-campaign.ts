import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ApiError } from "@/lib/api";
import { campaignQuery, campaignsQuery } from "../../shared/campaigns-queries";
import { deleteCampaign } from "../../shared/campaigns.service";

/**
 * One campaign (ai-and-chat.md, Campaigns): what it is, what its chat's composer needs to know
 * (read with the workspace's list), and deleting it. No markup.
 */
export function useCampaign(workspaceId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const campaign = useQuery(campaignQuery(workspaceId, campaignId));
  const list = useQuery(campaignsQuery(workspaceId));

  const remove = useMutation({
    mutationFn: () => deleteCampaign(workspaceId, campaignId),
    onSuccess: async () => {
      await navigate({ to: "/w/$workspaceId/campaigns", params: { workspaceId } });
      queryClient.removeQueries({ queryKey: campaignQuery(workspaceId, campaignId).queryKey });
      await queryClient.invalidateQueries({ queryKey: campaignsQuery(workspaceId).queryKey });
    },
  });

  return {
    campaign,
    /** Gone, or never in this workspace: said differently from a failed load. */
    notFound: campaign.error instanceof ApiError && campaign.error.status === 404,
    access: {
      replies: list.data?.replies,
      lead: list.data?.lead,
      briefReady: list.data?.briefReady ?? false,
      pictures: list.data?.pictures ?? false,
      maxPictures: list.data?.maxPictures ?? 0,
    },
    /** After a message or a reply: the credits used, the summary and the list's order may have changed. */
    refresh: () => void queryClient.invalidateQueries({ queryKey: campaignsQuery(workspaceId).queryKey }),
    remove: {
      run: () => remove.mutate(),
      pending: remove.isPending,
      error: remove.error ? (remove.error instanceof ApiError ? remove.error.errorCode : "unknown") : null,
      reset: () => remove.reset(),
    },
  };
}
