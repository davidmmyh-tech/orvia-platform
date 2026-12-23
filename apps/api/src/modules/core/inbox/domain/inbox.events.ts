/** Log event names for a store's messages and chats (backend-logging skill). Ids, the kind, the source and statuses only: never what a shopper wrote or how to reach them. */
export const InboxEvent = {
  messageReceived: "store_message.received",
  messageStatusChanged: "store_message.status_changed",
  chatStarted: "store_chat.started",
  chatLine: "store_chat.line",
  chatContactLeft: "store_chat.contact_left",
  chatClosed: "store_chat.closed",
  chatSettingsChanged: "store_chat.settings_changed",
} as const;
