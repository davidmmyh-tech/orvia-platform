/** A workspace's messages as the pages read them: the list, open or done, and the count of new ones. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getChatSettings, getMyInbox, getUnread, listChats, listMessages, type MessageKind, type MessagesShown, openChat } from "./inbox.service";

/** The counts are asked again when the live connection says so (realtime.md); this is only in case it cannot connect. */
const UNREAD_EVERY_MS = 5 * 60_000;

/** Everything about a workspace's messages: invalidated as one after a change. */
export const messagesKey = (workspaceId: string) => ["workspaces", workspaceId, "messages"] as const;

export const messagesQuery = (workspaceId: string, filter: { status: MessagesShown; kind?: MessageKind }) =>
  infiniteQueryOptions({
    queryKey: [...messagesKey(workspaceId), "list", filter] as const,
    queryFn: ({ pageParam, signal }) => listMessages(workspaceId, filter, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const unreadQuery = (workspaceId: string) =>
  queryOptions({ queryKey: [...messagesKey(workspaceId), "unread"] as const, queryFn: ({ signal }) => getUnread(workspaceId, signal), refetchInterval: UNREAD_EVERY_MS });

/** New messages across every workspace the person can open: the top bar's menu. */
export const myInboxQuery = queryOptions({ queryKey: ["me", "inbox"] as const, queryFn: ({ signal }) => getMyInbox(signal), refetchInterval: UNREAD_EVERY_MS });

/** The store's chats and one chat: under the messages key, so the live connection's "something changed" reads them again too. */
export const chatsQuery = (workspaceId: string) => queryOptions({ queryKey: [...messagesKey(workspaceId), "chats"] as const, queryFn: ({ signal }) => listChats(workspaceId, signal) });

export const chatQuery = (workspaceId: string, chatId: string) =>
  queryOptions({ queryKey: [...messagesKey(workspaceId), "chats", chatId] as const, queryFn: ({ signal }) => openChat(workspaceId, chatId, signal) });

export const chatSettingsQuery = (workspaceId: string) => queryOptions({ queryKey: ["workspaces", workspaceId, "chat-settings"] as const, queryFn: ({ signal }) => getChatSettings(workspaceId, signal) });
