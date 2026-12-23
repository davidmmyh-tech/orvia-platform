import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatQuery, chatSettingsQuery, chatsQuery, messagesKey } from "../../shared/inbox-queries";
import { closeChat, replyChat, type StoreChat } from "../../shared/inbox.service";

/**
 * A store's chats and the one open (sites/messages.md): the list, the settings' switch for the
 * header, one chat's lines, an answer with words, a picture or both, and closing. The live
 * connection reads them again when the workspace's inbox changes. No markup.
 */
export function useChats(workspaceId: string, chatId: string | undefined) {
  const queryClient = useQueryClient();
  const list = useQuery(chatsQuery(workspaceId));
  const settings = useQuery(chatSettingsQuery(workspaceId));
  const chat = useQuery({ ...chatQuery(workspaceId, chatId ?? ""), enabled: Boolean(chatId) });

  const took = (changed: StoreChat) => {
    queryClient.setQueryData(chatQuery(workspaceId, changed.id).queryKey, changed);
    // The list's order and the counts move with an answer or a close.
    void queryClient.invalidateQueries({ queryKey: chatsQuery(workspaceId).queryKey, exact: true });
    void queryClient.invalidateQueries({ queryKey: [...messagesKey(workspaceId), "unread"] });
    void queryClient.invalidateQueries({ queryKey: ["me", "inbox"] });
  };

  const reply = useMutation({ mutationFn: (line: { body: string; picture: File | null }) => replyChat(workspaceId, chatId!, line), onSuccess: took });
  const close = useMutation({ mutationFn: () => closeChat(workspaceId, chatId!), onSuccess: took });

  return { list, settings, chat, reply, close };
}
