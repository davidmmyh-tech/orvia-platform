import { Module } from "@nestjs/common";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { EmailWebhookController } from "./features/email-webhook/email-webhook.controller";

/** The email provider's webhook. Sending is in core. */
@Module({
  imports: [NotificationsModule],
  controllers: [EmailWebhookController],
})
export class CustomerNotificationsModule {}
