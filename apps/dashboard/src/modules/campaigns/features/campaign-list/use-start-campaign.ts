import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useNavigate } from "@tanstack/react-router";
import { startCampaignSchema, type StartCampaignValues } from "./start-campaign.schema";

/**
 * A new campaign starts in the Team chat (ai-and-chat.md, Campaigns; plan 17, fix 9): the goal the
 * person writes here opens a new chat with it in the composer, ready to send. Nothing is created
 * and nothing is sent here: the campaign exists once the chat's card is confirmed. No markup.
 */
export function useStartCampaign(workspaceId: string) {
  const navigate = useNavigate();
  const form = useAppForm<StartCampaignValues>({
    resolver: zodResolver(startCampaignSchema),
    defaultValues: { goal: "" },
  });
  return {
    form,
    submit: form.handleSubmit(({ goal }) => void navigate({ to: "/w/$workspaceId", params: { workspaceId }, search: { goal } })),
    reset: () => form.reset({ goal: "" }),
  };
}
