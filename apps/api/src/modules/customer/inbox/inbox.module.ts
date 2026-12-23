import { Module } from "@nestjs/common";
import { InboxModule } from "@/modules/core/inbox/inbox.module";
import { ChatSettingsController } from "./features/chat-settings/chat-settings.controller";
import { StoreChatsController } from "./features/chats/chats.controller";
import { StoreMessagesController } from "./features/messages/messages.controller";
import { MyInboxController } from "./features/my-inbox/my-inbox.controller";
import { MyInboxService } from "./features/my-inbox/my-inbox.service";

/** A store's messages and live chats from shoppers, for the dashboard (docs/features/sites/messages.md). */
@Module({
  imports: [InboxModule],
  controllers: [StoreMessagesController, StoreChatsController, ChatSettingsController, MyInboxController],
  providers: [MyInboxService],
})
export class CustomerInboxModule {}
