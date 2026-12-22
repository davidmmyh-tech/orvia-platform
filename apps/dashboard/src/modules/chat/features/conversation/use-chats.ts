import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { chatsKey, chatsQuery, conversationQuery } from "../../shared/chat-queries";
import { deleteChat, renameChat } from "../../shared/chat.service";

/** The workspace's chats (ai-and-chat.md, Chats): the list and its search, renaming and deleting one. No markup. */
export function useChats(workspaceId: string) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const q = search.trim();
  const list = useInfiniteQuery(chatsQuery(workspaceId, q));
  const changed = (id: string) =>
    Promise.all([queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }), queryClient.invalidateQueries({ queryKey: conversationQuery(workspaceId, id).queryKey })]);
  const rename = useMutation({ mutationFn: ({ id, title }: { id: string; title: string }) => renameChat(workspaceId, id, title), onSuccess: (_, { id }) => changed(id) });
  const remove = useMutation({ mutationFn: (id: string) => deleteChat(workspaceId, id), onSuccess: () => queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }) });
  const pages = list.data?.pages ?? [];
  return {
    list,
    /** What the composer needs to know: the same in every page of the list. */
    access: pages[0],
    items: pages.flatMap((page) => page.items),
    search,
    setSearch,
    searching: q !== "",
    rename,
    remove,
  };
}
