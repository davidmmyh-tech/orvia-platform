import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EmailSuppressions } from "./domain/email-suppressions";
import { Notifications, SEND_EMAIL_QUEUE } from "./domain/notifications";
import { EmailWebhookController } from "./features/email-webhook/email-webhook.controller";

export { notificationsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { Notifications, SEND_EMAIL_QUEUE, type SendEmailJob } from "./domain/notifications";
export type { EmailMessage, EmailTemplate } from "./domain/email-templates";
export { emailHash, EmailSuppressions, hashPrefix, type Suppression } from "./domain/email-suppressions";

/**
 * Customer emails (customer-accounts/README.md, Emails). The API queues them; the worker renders
 * and sends them through the email port (notifications.jobs.module.ts). Bounces and complaints
 * arrive at POST /v1/webhooks/email and suppress the address (admin-views-bounces-and-recovery.md).
 */
@Module({
  imports: [BullModule.registerQueue({ name: SEND_EMAIL_QUEUE })],
  controllers: [EmailWebhookController],
  providers: [Notifications, EmailSuppressions],
  exports: [Notifications, EmailSuppressions],
})
export class NotificationsModule {}
