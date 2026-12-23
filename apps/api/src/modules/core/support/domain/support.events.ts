/** Log event names for support conversations (backend-logging skill). Ids and counts only: never what anyone wrote. */
export const SupportEvent = {
  started: "support.started",
  userWrote: "support.user_line",
  staffReplied: "support.staff_replied",
  staffNoted: "support.staff_noted",
  closedNoReply: "support.closed_no_reply",
} as const;
