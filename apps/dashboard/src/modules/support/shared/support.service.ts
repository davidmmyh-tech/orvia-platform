/** The Help panel's calls to the API (support-chat.md): the user's own conversations with Orvistra's support. */
import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];

export type MySupport = Schemas["MySupportDto"];
export type SupportConversation = Schemas["SupportConversationDto"];
export type SupportLine = Schemas["SupportLineDto"];

export async function getMySupport(signal?: AbortSignal): Promise<MySupport> {
  return unwrap(await api.GET("/v1/support", { signal }));
}

export async function getSupportConversation(conversationId: string, signal?: AbortSignal): Promise<SupportConversation> {
  return unwrap(await api.GET("/v1/support/conversations/{conversationId}", { params: { path: { conversationId } }, signal }));
}

export async function markSupportRead(conversationId: string): Promise<void> {
  unwrap(await api.POST("/v1/support/conversations/{conversationId}/read", { params: { path: { conversationId } } }));
}

/** A line to support: words, a picture or both, and where the user is when it starts a conversation. */
export async function writeToSupport(line: { body: string; picture: File | null; workspaceId: string; page: string }): Promise<SupportConversation> {
  return unwrap(
    await api.POST("/v1/support/lines", {
      body: { body: line.body, workspaceId: line.workspaceId, page: line.page },
      bodySerializer: () => {
        const form = new FormData();
        if (line.body.trim()) form.append("body", line.body.trim());
        form.append("workspaceId", line.workspaceId);
        form.append("page", line.page);
        // The picture last: the API reads the fields before the bytes.
        if (line.picture) form.append("file", line.picture);
        return form;
      },
    }),
  );
}

/** A picture of the user's conversations, read with their session cookie. */
export function supportPictureUrl(fileId: string, thumbnail = true): string {
  return `${API_URL}/v1/support/pictures/${fileId}${thumbnail ? "?variant=thumbnail" : ""}`;
}
