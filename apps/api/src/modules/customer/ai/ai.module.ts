import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { AccountsModule } from "../accounts/accounts.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { AiBalance } from "./domain/ai-balance";
import { AiGate } from "./domain/ai-gate";
import { AiRates } from "./domain/ai-rates";
import { AiRunner } from "./domain/ai-runner";
import { AiSpendCheck } from "./domain/ai-spend-check";
import { Chats } from "./domain/chats";
import { OutputFeedbacks } from "./domain/output-feedback";
import { OutputFeedbackController } from "./features/output-feedback/output-feedback.controller";
import { ChatController } from "./features/chat/chat.controller";

/** Public surface for other modules (they import only this file). */
export { AI_SETTING_ID, AiGate, type AiGateState, utcDay } from "./domain/ai-gate";
export { AiBalance } from "./domain/ai-balance";
export { AiRates, type RatesRead } from "./domain/ai-rates";
export { AiRunner } from "./domain/ai-runner";
export { AiSpendCheck } from "./domain/ai-spend-check";
export { aiRules } from "./retention";
export { Chats } from "./domain/chats";
export { FeedbackEvent } from "./domain/ai.events";

/**
 * AI actions and the workspace chat (docs/features/ai-and-chat.md). Every AI action runs through
 * AiRunner: the text model is the TEXT_MODEL port, chosen by config, so the provider is switched
 * without touching this module.
 */
@Module({
  imports: [FlagsModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [ChatController, OutputFeedbackController],
  providers: [AiGate, AiBalance, AiRates, AiSpendCheck, AiRunner, Chats, OutputFeedbacks],
  exports: [AiRunner, AiGate, AiBalance, AiRates],
})
export class AiModule {}
