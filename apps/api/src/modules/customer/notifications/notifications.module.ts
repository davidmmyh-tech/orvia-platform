import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { Notifications, SEND_EMAIL_QUEUE } from "./domain/notifications";

/** Public surface for other modules (they import only this file). */
export { Notifications, SEND_EMAIL_QUEUE, type SendEmailJob } from "./domain/notifications";
export type { EmailMessage, EmailTemplate } from "./domain/email-templates";

/**
 * Customer emails (customer-accounts/README.md, Emails). The API queues them; the worker renders
 * and sends them through the email port (notifications.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: SEND_EMAIL_QUEUE })],
  providers: [Notifications],
  exports: [Notifications],
})
export class NotificationsModule {}
