import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "./entitlements.module";
import { TRIAL_EMAILS_QUEUE, TrialEmailsProcessor } from "./jobs/trial-emails.processor";

/** Public surface, for tests. */
export { TRIAL_EMAILS_QUEUE, TrialEmailsProcessor } from "./jobs/trial-emails.processor";

/** Trial emails on a schedule. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: TRIAL_EMAILS_QUEUE }), EntitlementsModule],
  providers: [TrialEmailsProcessor],
})
export class EntitlementsJobsModule {}
