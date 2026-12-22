import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { AI_BALANCE_QUEUE, AiBalance } from "./domain/ai-balance";
import { AiMediaModels } from "./domain/ai-media-models";
import { AiRates } from "./domain/ai-rates";
import { AI_DAILY_QUEUE, AiSpendCheck } from "./domain/ai-spend-check";
import { CheckBalanceProcessor } from "./jobs/check-balance.processor";
import { DailyAiProcessor } from "./jobs/daily-ai.processor";
import { AiModule } from "./ai.module";
import { COMPACT_CHATS_QUEUE } from "./domain/chat-compaction";
import { CompactChatsProcessor } from "./jobs/compact-chats.processor";

/** Public surface, for tests. */
export { AI_BALANCE_QUEUE, AiBalance } from "./domain/ai-balance";
export { AiRates } from "./domain/ai-rates";
export { AI_DAILY_QUEUE, AiSpendCheck } from "./domain/ai-spend-check";
export { COMPACT_CHATS_QUEUE } from "./domain/chat-compaction";

/** AI's scheduled jobs: the provider balance every hour; the model's prices and the provider's bill every day; compacting old chats every night. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: AI_BALANCE_QUEUE }, { name: AI_DAILY_QUEUE }, { name: COMPACT_CHATS_QUEUE }), AiModule],
  providers: [AiBalance, AiRates, AiMediaModels, AiSpendCheck, CheckBalanceProcessor, DailyAiProcessor, CompactChatsProcessor],
})
export class AiJobsModule {}
