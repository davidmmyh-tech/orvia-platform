import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "./entitlements.module";
import { CREDIT_RESETS_QUEUE, CreditResetsProcessor } from "./jobs/credit-resets.processor";
import { TRIAL_EMAILS_QUEUE, TrialEmailsProcessor } from "./jobs/trial-emails.processor";

/** Public surface, for tests. */
export { TRIAL_EMAILS_QUEUE, TrialEmailsProcessor } from "./jobs/trial-emails.processor";
export { CREDIT_RESETS_QUEUE, CreditResetsProcessor } from "./jobs/credit-resets.processor";

/** Trial emails and credit resets on a schedule. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: TRIAL_EMAILS_QUEUE }, { name: CREDIT_RESETS_QUEUE }), EntitlementsModule],
  providers: [TrialEmailsProcessor, CreditResetsProcessor],
})
export class EntitlementsJobsModule {}
