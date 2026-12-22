import { useMutation, useQueryClient } from "@tanstack/react-query";
import { conversationQuery } from "../../shared/chat-queries";
import { type ChatProposal, confirmProposal, dismissProposal, editProposal } from "../../shared/chat.service";

/**
 * Confirming or dismissing a proposal (ai-and-chat.md, Proposals). Each waits for the API: confirming
 * starts work and may charge. What the API answers replaces the card in the loaded chat; a
 * refusal is read back too, since the card keeps it. No markup.
 */
export function useProposal(workspaceId: string, conversationId: string, proposalId: string) {
  const queryClient = useQueryClient();
  const key = conversationQuery(workspaceId, conversationId).queryKey;
  const show = (proposal: ChatProposal) =>
    queryClient.setQueryData(key, (old) => (old ? { ...old, messages: old.messages.map((message) => ({ ...message, proposals: message.proposals.map((each) => (each.id === proposal.id ? proposal : each)) })) } : old));
  const reread = () => queryClient.invalidateQueries({ queryKey: key });
  return {
    confirm: useMutation({ mutationFn: () => confirmProposal(workspaceId, proposalId), onSuccess: show, onError: reread }),
    dismiss: useMutation({ mutationFn: () => dismissProposal(workspaceId, proposalId), onSuccess: show, onError: reread }),
    edit: useMutation({ mutationFn: (payload: Record<string, unknown>) => editProposal(workspaceId, proposalId, payload), onSuccess: show }),
  };
}
