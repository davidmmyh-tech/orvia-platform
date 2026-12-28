import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { chatsKey, chatsQuery, conversationQuery } from "../../shared/chat-queries";
import { deleteChat, renameChat } from "../../shared/chat.service";

/**
 * The workspace's chats (ai-and-chat.md, Chats): the list and its search, renaming and deleting
 * one. Whether the open chat can be written in never depends on the search: it is read with the
 * whole list, so looking for a chat closes nothing. No markup.
 */
export function useChats(workspaceId: string) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const q = search.trim();
  // While a search is looked for, the chats found before it stay on screen.
  const list = useInfiniteQuery({ ...chatsQuery(workspaceId, q), placeholderData: keepPreviousData });
  const all = useInfiniteQuery(chatsQuery(workspaceId, ""));
  const changed = (id: string) =>
    Promise.all([queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }), queryClient.invalidateQueries({ queryKey: conversationQuery(workspaceId, id).queryKey })]);
  const rename = useMutation({ mutationFn: ({ id, title }: { id: string; title: string }) => renameChat(workspaceId, id, title), onSuccess: (_, { id }) => changed(id) });
  const remove = useMutation({ mutationFn: (id: string) => deleteChat(workspaceId, id), onSuccess: () => queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }) });
  const pages = list.data?.pages ?? [];
  return {
    list,
    /** What the composer needs to know: the same in every page of the list. `unread`: it could not be read, and there is nothing from before. */
    access: all.data?.pages[0],
    unread: all.isLoadingError ? { error: all.error, retry: () => void all.refetch(), retrying: all.isFetching } : null,
    items: pages.flatMap((page) => page.items),
    search,
    setSearch,
    searching: q !== "",
    rename,
    remove,
  };
}
