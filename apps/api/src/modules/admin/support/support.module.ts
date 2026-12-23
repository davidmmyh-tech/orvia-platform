import { Module } from "@nestjs/common";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { SupportModule } from "@/modules/core/support/support.module";
import { SupportConversationsController } from "./features/conversations/conversations.controller";
import { SupportHoursController } from "./features/hours/hours.controller";
import { StaffLiveController } from "./features/live/live.controller";

/** The admin's support inbox, hours and live connection (docs/features/support-chat.md). */
@Module({
  imports: [SupportModule, RealtimeModule],
  controllers: [SupportConversationsController, SupportHoursController, StaffLiveController],
})
export class AdminSupportModule {}
