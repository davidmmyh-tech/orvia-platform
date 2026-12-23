import { Module } from "@nestjs/common";
import { FilesModule } from "@/modules/core/files/files.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { ChatSettings } from "./domain/chat-settings";
import { InboxNumbers } from "./domain/inbox-numbers";
import { StoreChats } from "./domain/store-chats";
import { StoreMessages } from "./domain/store-messages";

/** Public surface for other modules (they import only this file). */
export { StoreMessages } from "./domain/store-messages";
export { type LineInput, StoreChats } from "./domain/store-chats";
export { ChatSettings } from "./domain/chat-settings";
export { InboxNumbers } from "./domain/inbox-numbers";
export { ChatHoursDto, ChatLineDto, ChatSettingsDto, ChatSpanDto, LeaveChatContactDto, ReplyChatDto, SaveChatSettingsDto, SendChatLineDto, SetChatStatusDto, ShopperChatDto, ShopperChatSentDto, ShopperChatStateDto, chatLineBody, ChatBubbleDto, ChatPictureQueryDto, StoreChatDto, StoreChatLineDto, StoreChatsDto, StoreChatSummaryDto } from "./domain/chat.dto";
export { CHATS_PER_HOUR, LINES_PER_MINUTE } from "./domain/chat-rules";
export { CreateStoreMessageDto, ListStoreMessagesQuery, SetStoreMessageStatusDto, StoreMessageDto, StoreMessageFormDto, StoreMessagesPageDto, StoreMessagesUnreadDto, MyInboxDto, InboxNumbersDto, WorkspaceInboxDto } from "./domain/inbox.dto";
export { MESSAGE_BOUNDS, MESSAGES_PER_HOUR, STORE_MESSAGE_KINDS, STORE_MESSAGE_STATUSES } from "./domain/message-rules";
export { inboxRules } from "./retention";

/**
 * A store's inbox (docs/features/sites/messages.md): what shoppers write to a store, read in its
 * workspace, and its live chat, told over the live connection (docs/features/realtime.md).
 */
@Module({
  imports: [FilesModule, FlagsModule, SitesModule, RealtimeModule],
  providers: [StoreMessages, StoreChats, ChatSettings, InboxNumbers],
  exports: [StoreMessages, StoreChats, ChatSettings, InboxNumbers],
})
export class InboxModule {}
