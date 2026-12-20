/**
 * Customer emails (docs/features/customer-accounts/README.md, Emails): modules ask Notifications to
 * send; a job sends through the email port and respects suppressions.
 */
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EmailSuppressions } from "./domain/email-suppressions";
import { Notifications, SEND_EMAIL_QUEUE } from "./domain/notifications";

export { notificationsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { Notifications, SEND_EMAIL_QUEUE, type SendEmailJob } from "./domain/notifications";
export type { EmailMessage, EmailSender, EmailTemplate, StoreOrderMail } from "./domain/email-templates";
export { emailHash, EmailSuppressions, hashPrefix, type Suppression } from "./domain/email-suppressions";

/**
 * Customer emails (customer-accounts/README.md, Emails). The API queues them; the worker renders
 * and sends them through the email port (notifications.jobs.module.ts). Bounces and complaints
 * arrive at POST /v1/webhooks/email and suppress the address (admin-views-bounces-and-recovery.md).
 */
// For this module's features in the caller groups.
export { NotificationEvent } from "./domain/notifications.events";

@Module({
  imports: [BullModule.registerQueue({ name: SEND_EMAIL_QUEUE })],
  providers: [Notifications, EmailSuppressions],
  exports: [Notifications, EmailSuppressions],
})
export class NotificationsModule {}
