import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EmailSuppressions } from "./domain/email-suppressions";
import { SEND_EMAIL_QUEUE } from "./domain/notifications";
import { SendEmailProcessor } from "./jobs/send-email.processor";

/** Public surface, for tests. */
export { SendEmailProcessor } from "./jobs/send-email.processor";
export { renderEmail } from "./domain/email-templates";

/** Sends the queued customer emails. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: SEND_EMAIL_QUEUE })],
  providers: [SendEmailProcessor, EmailSuppressions],
})
export class NotificationsJobsModule {}
