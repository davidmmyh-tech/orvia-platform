/** A store's messages from shoppers (sites/messages.md): the API calls. */
import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type StoreMessage = Schemas["StoreMessageDto"];
export type StoreMessagesPage = Schemas["StoreMessagesPageDto"];
export type MessageKind = Schemas["StoreMessageKind"];
export type MessageStatus = Schemas["StoreMessageStatus"];
export type MessagesShown = "open" | "done";
export type MyInbox = Schemas["MyInboxDto"];

export async function listMessages(workspaceId: string, filter: { status: MessagesShown; kind?: MessageKind }, cursor: string | undefined, signal?: AbortSignal): Promise<StoreMessagesPage> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/messages", { params: { path: { workspaceId }, query: { status: filter.status, kind: filter.kind, cursor } }, signal }));
}

/** What waits in the store's inbox: `unread` in all, `chats` of them chats. */
export async function getUnread(workspaceId: string, signal?: AbortSignal): Promise<{ unread: number; chats: number }> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/messages/unread", { params: { path: { workspaceId } }, signal }));
}

export async function setMessageStatus(workspaceId: string, messageId: string, status: MessageStatus): Promise<StoreMessage> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/messages/{messageId}", { params: { path: { workspaceId, messageId } }, body: { status } }));
}

export async function getMyInbox(signal?: AbortSignal): Promise<MyInbox> {
  return unwrap(await api.GET("/v1/me/inbox", { signal }));
}

export type StoreChatSummary = Schemas["StoreChatSummaryDto"];
export type StoreChat = Schemas["StoreChatDto"];
export type StoreChatLine = Schemas["StoreChatLineDto"];
export type ChatSettings = Schemas["ChatSettingsDto"];
export type ChatHours = Schemas["ChatHoursDto"];

export async function listChats(workspaceId: string, signal?: AbortSignal): Promise<StoreChatSummary[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chats", { params: { path: { workspaceId } }, signal })).items;
}

/** One chat with its lines; reading it marks it read for the workspace. */
export async function openChat(workspaceId: string, chatId: string, signal?: AbortSignal): Promise<StoreChat> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chats/{chatId}", { params: { path: { workspaceId, chatId } }, signal }));
}

/** An answer as a form: its words, a picture, or both. */
export async function replyChat(workspaceId: string, chatId: string, line: { body: string; picture: File | null }): Promise<StoreChat> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/chats/{chatId}/lines", {
      params: { path: { workspaceId, chatId } },
      body: { body: line.body },
      bodySerializer: () => {
        const form = new FormData();
        if (line.body.trim()) form.append("body", line.body.trim());
        // The picture last: the API reads the fields before the bytes.
        if (line.picture) form.append("file", line.picture);
        return form;
      },
    }),
  );
}

export async function closeChat(workspaceId: string, chatId: string): Promise<StoreChat> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/chats/{chatId}", { params: { path: { workspaceId, chatId } }, body: { status: "closed" } }));
}

export async function getChatSettings(workspaceId: string, signal?: AbortSignal): Promise<ChatSettings> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chat-settings", { params: { path: { workspaceId } }, signal }));
}

export async function saveChatSettings(workspaceId: string, settings: { enabled: boolean; hours: ChatHours }): Promise<ChatSettings> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/chat-settings", { params: { path: { workspaceId } }, body: settings }));
}

/** Where the browser reads a chat's picture from, for an `<img>`: the workspace's file, checked by session. */
export function chatPictureUrl(workspaceId: string, fileId: string, thumbnail = true): string {
  return `${API_URL}/v1/workspaces/${workspaceId}/files/${fileId}/content${thumbnail ? "?variant=thumbnail" : ""}`;
}
