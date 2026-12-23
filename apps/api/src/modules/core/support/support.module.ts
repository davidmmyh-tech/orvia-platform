import { Module } from "@nestjs/common";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { SupportConversations } from "./domain/support-conversations";
import { SupportHours } from "./domain/support-hours";
import { SupportNumbers } from "./domain/support-numbers";

/** Public surface for other modules (they import only this file). */
export { SupportConversations, type SupportLineInput } from "./domain/support-conversations";
export { SupportHours } from "./domain/support-hours";
export { SupportNumbers } from "./domain/support-numbers";
export * from "./domain/support.dto";
export { SUPPORT_BOUNDS, SUPPORT_LINES_PER_MINUTE } from "./domain/support-rules";
export { supportRules } from "./retention";

/**
 * Support (docs/features/support-chat.md): a dashboard user asks Orvistra and staff answer from the
 * admin, told over the live connection (docs/features/realtime.md).
 */
@Module({
  imports: [CustomerAuthModule, FilesModule, FlagsModule, NotificationsModule, RealtimeModule],
  providers: [SupportConversations, SupportHours, SupportNumbers],
  exports: [SupportConversations, SupportHours, SupportNumbers],
})
export class SupportModule {}
