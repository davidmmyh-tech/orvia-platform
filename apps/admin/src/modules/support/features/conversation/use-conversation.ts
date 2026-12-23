import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { answeringQuery, SUPPORT_KEY, supportConversationQuery } from "../../shared/support-queries";
import { assignSupport, closeSupport, type SupportConversation, takeSupport, writeSupport } from "../../shared/support.service";
import { useLiveSupport } from "../../shared/use-live-support";

/**
 * One support conversation for staff (support-chat.md): read live; taken, given to someone (an
 * admin), closed; answered or noted. Each action waits for the API, which says who has it. No markup.
 */
export function useConversation(conversationId: string, canAssign: boolean) {
  useLiveSupport();
  const queryClient = useQueryClient();
  const conversation = useQuery(supportConversationQuery(conversationId));
  const answering = useQuery({ ...answeringQuery, enabled: canAssign });
  const [note, setNote] = useState(false);

  const saved = (next: SupportConversation) => {
    queryClient.setQueryData(supportConversationQuery(conversationId).queryKey, next);
    // The lists and numbers change with it.
    void queryClient.invalidateQueries({ queryKey: [...SUPPORT_KEY, "list"] });
    void queryClient.invalidateQueries({ queryKey: [...SUPPORT_KEY, "numbers"] });
  };

  const take = useMutation({ mutationFn: () => takeSupport(conversationId), onSuccess: saved });
  const assign = useMutation({ mutationFn: (staffId: string) => assignSupport(conversationId, staffId), onSuccess: saved });
  const close = useMutation({ mutationFn: () => closeSupport(conversationId), onSuccess: saved });
  const write = useMutation({
    mutationFn: (line: { body: string; picture: File | null }) => writeSupport(conversationId, { ...line, internal: note }),
    onSuccess: saved,
  });

  return { conversation, answering, take, assign, close, write, note, setNote };
}
