import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { AI_BALANCE_QUEUE, AiBalance } from "./domain/ai-balance";
import { CheckBalanceProcessor } from "./jobs/check-balance.processor";

/** Public surface, for tests. */
export { AI_BALANCE_QUEUE, AiBalance } from "./domain/ai-balance";

/** AI's scheduled job: the provider balance. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: AI_BALANCE_QUEUE })],
  providers: [AiBalance, CheckBalanceProcessor],
})
export class AiJobsModule {}
