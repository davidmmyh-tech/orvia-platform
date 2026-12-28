import { useMutation, useQueryClient } from "@tanstack/react-query";
import { conversationQuery } from "../../shared/chat-queries";
import { type ChatProposal, confirmProposal, dismissProposal, editProposalItem } from "../../shared/chat.service";

/**
 * Confirming, changing or dismissing a proposal (ai-and-chat.md, Proposals). Each waits for the
 * API: confirming starts work and may charge. What the API answers replaces the card in the loaded
 * chat: an item that was refused is part of that answer, not an error. When the request itself
 * fails, the chat is read again, since some items may have started, or the card may not stand any more. Once confirmed, what the
 * workspace shows elsewhere is read again (its tasks, campaigns, products, site): the work that
 * started is told and counted at once, and the page its link leads to is not an old one. No markup.
 */
export function useProposal(workspaceId: string, conversationId: string, proposalId: string) {
  const queryClient = useQueryClient();
  const key = conversationQuery(workspaceId, conversationId).queryKey;
  const show = (proposal: ChatProposal) =>
    queryClient.setQueryData(key, (old) => (old ? { ...old, messages: old.messages.map((message) => ({ ...message, proposals: message.proposals.map((each) => (each.id === proposal.id ? proposal : each)) })) } : old));
  const reread = () => queryClient.invalidateQueries({ queryKey: key });
  /** Everything of the workspace but its chats (shown from the answer) and what an editor is editing. */
  const started = (proposal: ChatProposal) => {
    show(proposal);
    void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId], predicate: (query) => query.queryKey[2] !== "chat" && query.meta?.beingEdited !== true });
  };
  return {
    confirm: useMutation({ mutationFn: () => confirmProposal(workspaceId, proposalId), onSuccess: started, onError: reread }),
    dismiss: useMutation({ mutationFn: () => dismissProposal(workspaceId, proposalId), onSuccess: show, onError: reread }),
    editItem: useMutation({ mutationFn: (change: { index: number; payload: Record<string, unknown> }) => editProposalItem(workspaceId, proposalId, change.index, change.payload), onSuccess: show, onError: reread }),
  };
}
