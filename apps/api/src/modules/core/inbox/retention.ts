/** How long a store's messages and chats are kept (sites/messages.md, Retention): 90 days after their last change, lines, pictures and settings going with their parent. */
import { age, moduleRules, withParent } from "@/infra/retention/retention-rule";
import { CHAT_KEEP_DAYS } from "./domain/chat-rules";
import { MESSAGE_KEEP_DAYS } from "./domain/message-rules";

/** A store's messages from shoppers (docs/features/sites/messages.md). */
export const inboxRules = moduleRules("inbox", [
  age({
    id: "inbox.store_messages",
    model: "StoreMessage",
    personalData: true,
    field: "changedAt",
    days: MESSAGE_KEEP_DAYS,
    description: "A shopper's message to a store (what they wrote, their name, email and phone) is deleted 90 days after it was written or its status last changed, and with the store.",
  }),
  age({
    id: "inbox.store_chats",
    model: "StoreChat",
    personalData: true,
    field: "changedAt",
    days: CHAT_KEEP_DAYS,
    description: "A shopper's live chat with a store, with its lines and the contact they left, is deleted 90 days after its last line or change, and with the store.",
  }),
  withParent({ id: "inbox.store_chat_lines", model: "StoreChatLine", parent: "StoreChat", personalData: true, description: "A chat's lines (what the shopper and the merchant wrote) are deleted with the chat. The person who wrote a merchant's line is cleared from it when they are deleted." }),
  withParent({ id: "inbox.store_chat_settings", model: "StoreChatSettings", parent: "Store", personalData: false, description: "A store's chat switch and hours are kept while the store is, and deleted with it." }),
]);
