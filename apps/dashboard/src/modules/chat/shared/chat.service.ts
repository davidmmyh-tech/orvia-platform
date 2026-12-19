import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import { readEvents } from "@/lib/sse";

/** API calls of the chat module. Hooks and queries call these, never `api` directly. */

/** The role of the team that leads every campaign's chat. */
export type ChatLead = components["schemas"]["ChatLeadRole"];
export type ChatReplies = components["schemas"]["ChatReplies"];
export type ChatDetail = components["schemas"]["ChatConversationDetailDto"];
export type ChatMessage = components["schemas"]["ChatMessageDto"];
export type ChatPicture = components["schemas"]["ChatPictureDto"];
export type ReplyFeedback = components["schemas"]["OutputFeedbackDto"];
export type ReplyFeedbackBody = components["schemas"]["GiveOutputFeedbackDto"];
export type FeedbackReason = components["schemas"]["FeedbackReason"];

/** A message's body: its pictures go as the ids of workspace files, and only when it has some. */
const bodyOf = (content: string, fileIds: string[]) =>
  fileIds.length > 0 ? { content, fileIds } : { content };

const inConversation = (workspaceId: string, conversationId: string) => ({
  params: { path: { workspaceId, conversationId } },
});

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

export async function sendMessage(
  workspaceId: string,
  conversationId: string,
  content: string,
  fileIds: string[] = [],
): Promise<ChatMessage> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/messages", {
      ...inConversation(workspaceId, conversationId),
      body: bodyOf(content, fileIds),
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
  let done: ChatMessage | null = null;
  await readEvents(result.response, (event, data) => {
    if (event === "text") onText((data as { text: string }).text);
    if (event === "done") done = data as ChatMessage;
  });
  return done;
}
