/**
 * What the live connection says (docs/features/realtime.md), and its rooms. An event names what to
 * read again, never what to show. The dashboard listens for the same names (`lib/realtime.ts`).
 */
export const RealtimeEvent = {
  /** A workspace's store messages changed: one came, or one was read or done. `{ workspaceId }`. */
  inboxChanged: "inbox.changed",
  /** A chat has a new line, or was closed: to the shopper's browser. `{ chatId }`. */
  chatChanged: "chat.changed",
  /** A workspace's Team chat has a new message, is being answered or was, or its proposal was changed or decided: to everyone in the workspace. `{ workspaceId, conversationId }`. */
  teamChatChanged: "team-chat.changed",
  /** A support conversation has a new line, was taken or closed: to its user, and to staff. `{ conversationId }`. */
  supportChanged: "support.changed",
} as const;

/** Log event names of the live connection: ids and counts only. */
export const RealtimeLog = {
  ticketIssued: "realtime.ticket_issued",
  refused: "realtime.refused",
} as const;

export const roomOf = {
  user: (userId: string) => `user:${userId}`,
  workspace: (workspaceId: string) => `workspace:${workspaceId}`,
  chat: (chatId: string) => `chat:${chatId}`,
  /** Every staff member who may answer support, with the admin open. */
  supportStaff: () => "support:staff",
};
