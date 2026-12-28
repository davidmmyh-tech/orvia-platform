import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import { readEvents } from "@/lib/sse";

/** API calls of the chat module. Hooks and queries call these, never `api` directly. */

/** The role of the team that answers in every chat: the Team chat. */
export type TeamChatRole = components["schemas"]["TeamChatRole"];
export type ChatReplies = components["schemas"]["ChatReplies"];
export type ChatDetail = components["schemas"]["ChatConversationDetailDto"];
export type ChatMessage = components["schemas"]["ChatMessageDto"];
export type ChatPicture = components["schemas"]["ChatPictureDto"];
export type ReplyFeedback = components["schemas"]["OutputFeedbackDto"];
export type ReplyFeedbackBody = components["schemas"]["GiveOutputFeedbackDto"];
export type FeedbackReason = components["schemas"]["FeedbackReason"];

export type WaitingItem = components["schemas"]["WaitingItemDto"];

/** What waits for the person in the whole workspace. */
export async function getWaiting(workspaceId: string, signal?: AbortSignal): Promise<WaitingItem[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chat/waiting", { params: { path: { workspaceId } }, signal })).items;
}

export type Suggestion = components["schemas"]["SuggestionDto"];

/** What a new chat suggests before it is asked. */
export async function getSuggestions(workspaceId: string, signal?: AbortSignal): Promise<Suggestion[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/chat/suggestions", { params: { path: { workspaceId } }, signal })).items;
}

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
 * the Team chat reads first (ai-and-chat.md, Reading), `onText` gets each piece, `onPreparing`
 * is told the kind of each part of the work it proposes as it is written, and the saved reply comes back at the end;
 * null when the connection ended first. `onOpen`: the API began the reply, so the pictures sent are read. The reply is
 * the chat's: it goes on when nobody reads it here any more, and only `stopReply` ends it early (ai-and-chat.md, A reply
 * goes on). A refusal before the stream throws an ApiError, like any call.
 */
export async function streamReply(
  workspaceId: string,
  conversationId: string,
  { onText, onReading, onPreparing, onOpen }: { onText: (text: string) => void; onReading?: (reads: ChatRead[]) => void; onPreparing?: (kind: string | null) => void; onOpen?: () => void },
): Promise<ChatMessage | null> {
  const result = await api.POST(
    "/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply",
    { ...inConversation(workspaceId, conversationId), parseAs: "stream" },
  );
  if (!result.response.ok || !result.response.body) unwrap(result);
  onOpen?.();
  let done: ChatMessage | null = null;
  await readEvents(result.response, (event, data) => {
    if (event === "reading") onReading?.((data as components["schemas"]["ChatReadingEventDto"]).reads);
    if (event === "text") onText((data as { text: string }).text);
    if (event === "preparing") onPreparing?.((data as components["schemas"]["ChatPreparingEventDto"]).kind);
    if (event === "done") done = data as ChatMessage;
  });
  return done;
}

/** Stops the reply being written in a chat, whoever asked for it. What was written so far is saved. */
export async function stopReply(workspaceId: string, conversationId: string): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/stop", inConversation(workspaceId, conversationId)));
}

/** One thing the Team chat reads before it answers, and what it looks for there. */
export type ChatRead = components["schemas"]["ChatReadDto"];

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
/** One item of the work a proposal holds: a role's part. */
export type ChatProposalItem = components["schemas"]["ProposalItemDto"];

const inProposal = (workspaceId: string, proposalId: string) => ({ params: { path: { workspaceId, proposalId } } });

/** The team does the proposed work, through the module whose work it is. */
export async function confirmProposal(workspaceId: string, proposalId: string): Promise<ChatProposal> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/confirm", inProposal(workspaceId, proposalId)));
}

/** Not now: nothing is made. */
export async function dismissProposal(workspaceId: string, proposalId: string): Promise<ChatProposal> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/dismiss", inProposal(workspaceId, proposalId)));
}

/** Changes what one item of a proposal holds before it starts. */
export async function editProposalItem(workspaceId: string, proposalId: string, index: number, payload: Record<string, unknown>): Promise<ChatProposal> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/items/{index}", { params: { path: { workspaceId, proposalId, index } }, body: { payload } }));
}

/** What a recording says, as text for the message box. The recording is not kept (ai-and-chat.md, Speaking). */
export async function writeDown(workspaceId: string, recording: Blob): Promise<components["schemas"]["VoiceTextDto"]> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/chat/voice", {
      params: { path: { workspaceId } },
      body: { file: "" },
      bodySerializer: () => {
        const form = new FormData();
        form.append("file", recording, "voice");
        return form;
      },
    }),
  );
}
