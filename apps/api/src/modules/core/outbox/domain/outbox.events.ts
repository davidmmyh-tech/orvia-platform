/** Log event names for the outbox (backend-logging skill). Ids, the kind and a failure's code only. */
export const OutboxEvent = {
  sendFailed: "outbox.send_failed",
  gaveUp: "outbox.gave_up",
  noSender: "outbox.no_sender",
  retried: "outbox.retried",
  discarded: "outbox.discarded",
} as const;
