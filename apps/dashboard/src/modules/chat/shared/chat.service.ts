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

/**
 * Asks for the reply to the last message and reads it as it is written: `onReading` is told what
 * the Team lead reads first (ai-and-chat.md, Reading), `onText` gets each piece,
 * and the saved reply comes back at the end. Aborting `signal` stops it (the API saves what was
 * written). A refusal before the stream throws an ApiError, like any call.
 */
export async function streamReply(
  workspaceId: string,
  conversationId: string,
  { signal, onText, onReading }: { signal: AbortSignal; onText: (text: string) => void; onReading?: (readers: string[]) => void },
): Promise<ChatMessage | null> {
  const result = await api.POST(
    "/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply",
    { ...inConversation(workspaceId, conversationId), parseAs: "stream", signal },
  );
  if (!result.response.ok || !result.response.body) unwrap(result);
  let done: ChatMessage | null = null;
  await readEvents(result.response, (event, data) => {
    if (event === "reading") onReading?.((data as { readers: string[] }).readers);
    if (event === "text") onText((data as { text: string }).text);
    if (event === "done") done = data as ChatMessage;
  });
  return done;
}

export type ChatList = components["schemas"]["ChatListDto"];
export type ChatSummary = components["schemas"]["ChatConversationDto"];

/** The workspace's chats, newest first; `q` narrows them by name. */
export async function listChats(workspaceId: string, query: { q?: string; cursor?: string }, signal?: AbortSignal): Promise<ChatList> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chat/conversations", { params: { path: { workspaceId }, query }, signal }));
}

/** A new chat with its first message; its reply is asked for next. */
export async function startChat(workspaceId: string, content: string, fileIds: string[] = []): Promise<ChatDetail> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/conversations", { params: { path: { workspaceId } }, body: bodyOf(content, fileIds) }));
}

export async function renameChat(workspaceId: string, conversationId: string, title: string): Promise<ChatSummary> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}", { ...inConversation(workspaceId, conversationId), body: { title } }));
}

export async function deleteChat(workspaceId: string, conversationId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}", inConversation(workspaceId, conversationId)));
}

export type ChatProposal = components["schemas"]["ChatProposalDto"];

const inProposal = (workspaceId: string, proposalId: string) => ({ params: { path: { workspaceId, proposalId } } });

/** The team does the proposed work, through the module whose work it is. */
export async function confirmProposal(workspaceId: string, proposalId: string): Promise<ChatProposal> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/confirm", inProposal(workspaceId, proposalId)));
}

/** Not now: nothing is made. */
export async function dismissProposal(workspaceId: string, proposalId: string): Promise<ChatProposal> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/dismiss", inProposal(workspaceId, proposalId)));
}

/** Changes what a proposal holds before it is confirmed. */
export async function editProposal(workspaceId: string, proposalId: string, payload: Record<string, unknown>): Promise<ChatProposal> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}", { ...inProposal(workspaceId, proposalId), body: { payload } }));
}
