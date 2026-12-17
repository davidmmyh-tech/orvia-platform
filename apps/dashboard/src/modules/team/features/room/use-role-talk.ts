import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { campaignsQuery } from "@/modules/campaigns";
import { roleChatQuery } from "../../shared/role-queries";
import { askRole, type RoleChat } from "../../shared/role.service";
import type { RoleId } from "../../shared/team.service";

/**
 * A conversation with one role (team-roles.md, Talking to a role): what it is about (a campaign,
 * or nothing in particular), its messages, and asking. The answer shows as it is written, then
 * comes back with the question, saved; when none comes, nothing was saved and the question can be
 * asked again. No markup.
 */
export function useRoleTalk(workspaceId: string, roleId: RoleId, leadsChat: boolean) {
  const queryClient = useQueryClient();
  /** The campaign the conversation is about. Null: general. */
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const campaigns = useQuery(campaignsQuery(workspaceId));
  /** The role leads the campaign chats, so its conversation about this campaign is the campaign's own chat: there is none here to read or ask in. */
  const inCampaignChat = leadsChat && campaignId !== null;
  const chat = useQuery({ ...roleChatQuery(workspaceId, roleId, campaignId), enabled: !inCampaignChat });
  /** The answer so far, while it is written. */
  const [writing, setWriting] = useState("");
  const ask = useMutation({
    mutationFn: (content: string) => askRole(workspaceId, roleId, content, campaignId, (text) => setWriting((soFar) => soFar + text)),
    onMutate: () => setWriting(""),
    onSettled: () => setWriting(""),
    onSuccess: (exchange) => {
      queryClient.setQueryData<RoleChat>(roleChatQuery(workspaceId, roleId, campaignId).queryKey, (old) => ({ messages: [...(old?.messages ?? []), exchange.message, exchange.reply] }));
    },
  });
  return {
    /** The campaigns to choose from; empty while they load or when they did not. */
    campaigns: campaigns.data?.campaigns ?? [],
    campaignId,
    inCampaignChat,
    about: (id: string | null) => {
      ask.reset();
      setCampaignId(id);
    },
    chat,
    ask: (content: string, done: () => void) => ask.mutate(content, { onSuccess: done }),
    /** The question being answered now. */
    asking: ask.isPending ? ask.variables : null,
    /** What the role has written of its answer so far; empty while it thinks. */
    writing,
    /** An errorCode to show, when the last question got no answer. */
    error: ask.error ? (ask.error instanceof ApiError ? ask.error.errorCode : "unknown") : null,
  };
}
