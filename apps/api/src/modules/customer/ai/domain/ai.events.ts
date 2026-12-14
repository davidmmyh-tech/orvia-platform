/** Log event names for AI actions and chat (backend-logging skill). Ids, counts and costs only: never what was written. */
export const AiEvent = {
  ran: "ai.ran",
  failed: "ai.failed",
  capReached: "ai.cap_reached",
  spendNotRecorded: "ai.spend_not_recorded",
  balanceChecked: "ai.balance_checked",
  balanceCheckFailed: "ai.balance_check_failed",
} as const;

export const ChatEvent = {
  conversationStarted: "chat.conversation_started",
  conversationDeleted: "chat.conversation_deleted",
  replied: "chat.replied",
} as const;
