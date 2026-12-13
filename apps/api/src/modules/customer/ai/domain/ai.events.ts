/** Log event names for AI actions and chat (backend-logging skill). Ids, counts and costs only: never what was written. */
export const AiEvent = {
  ran: "ai.ran",
  failed: "ai.failed",
} as const;

export const ChatEvent = {
  conversationStarted: "chat.conversation_started",
  conversationDeleted: "chat.conversation_deleted",
  replied: "chat.replied",
} as const;
