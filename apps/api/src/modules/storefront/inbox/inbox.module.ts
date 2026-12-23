import { Module } from "@nestjs/common";
import { InboxModule } from "@/modules/core/inbox/inbox.module";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { StorefrontChatController } from "./features/chat/chat.controller";
import { ShopperChatTickets } from "./features/chat/shopper-chat-tickets";
import { StorefrontMessagesController } from "./features/messages/messages.controller";

/** What a shopper sends a store: a message, or lines in a live chat (docs/features/sites/messages.md). */
@Module({
  imports: [InboxModule, RealtimeModule],
  controllers: [StorefrontMessagesController, StorefrontChatController],
  providers: [ShopperChatTickets],
})
export class StorefrontInboxModule {}
