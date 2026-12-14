import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the chat module. Hooks and queries call these, never `api` directly. */

export type ChatList = components["schemas"]["ChatListDto"];
export type ChatConversation = components["schemas"]["ChatConversationDto"];
export type ChatDetail = components["schemas"]["ChatConversationDetailDto"];
export type ChatMessage = components["schemas"]["ChatMessageDto"];
export type ReplyFeedback = components["schemas"]["OutputFeedbackDto"];
export type ReplyFeedbackBody = components["schemas"]["GiveOutputFeedbackDto"];
export type FeedbackReason = components["schemas"]["FeedbackReason"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const inConversation = (workspaceId: string, conversationId: string) => ({
  params: { path: { workspaceId, conversationId } },
});

export async function listConversations(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<ChatList> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/chat/conversations", {
      ...at(workspaceId),
      signal,
    }),
  );
}

export async function getConversation(
  workspaceId: string,
  conversationId: string,
  signal?: AbortSignal,
): Promise<ChatDetail> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}", {
      ...inConversation(workspaceId, conversationId),
      signal,
    }),
  );
}

/** A new conversation with its first message. */
export async function startConversation(
  workspaceId: string,
  content: string,
): Promise<ChatConversation> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/chat/conversations", {
      ...at(workspaceId),
      body: { content },
    }),
  );
}

export async function sendMessage(
  workspaceId: string,
  conversationId: string,
  content: string,
): Promise<ChatMessage> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/messages", {
      ...inConversation(workspaceId, conversationId),
      body: { content },
    }),
  );
}

export async function deleteConversation(
  workspaceId: string,
  conversationId: string,
): Promise<void> {
  unwrap(
    await api.DELETE("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}", {
      ...inConversation(workspaceId, conversationId),
    }),
  );
}

/** The caller's one rating of a reply; sending again replaces it. */
export async function rateReply(
  workspaceId: string,
  messageId: string,
  body: ReplyFeedbackBody,
): Promise<ReplyFeedback> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/chat/replies/{messageId}/feedback", {
      params: { path: { workspaceId, messageId } },
      body,
    }),
  );
}

/**
 * Asks for the reply to the last message and reads it as it is written: `onText` gets each piece,
 * and the saved reply comes back at the end. Aborting `signal` stops it (the API saves what was
 * written). A refusal before the stream throws an ApiError, like any call.
 */
export async function streamReply(
  workspaceId: string,
  conversationId: string,
  { signal, onText }: { signal: AbortSignal; onText: (text: string) => void },
): Promise<ChatMessage | null> {
  const result = await api.POST(
    "/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply",
    { ...inConversation(workspaceId, conversationId), parseAs: "stream", signal },
  );
  if (!result.response.ok || !result.response.body) unwrap(result);
  const reader = result.response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let done: ChatMessage | null = null;
  for (;;) {
    const { value, done: ended } = await reader.read();
    if (ended) break;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const block of events) {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      if (!event || !data) continue;
      if (event === "text") onText((JSON.parse(data) as { text: string }).text);
      if (event === "done") done = JSON.parse(data) as ChatMessage;
    }
  }
  return done;
}
