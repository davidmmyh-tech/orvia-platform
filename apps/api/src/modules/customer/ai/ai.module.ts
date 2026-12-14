import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { AccountsModule } from "../accounts/accounts.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { AiBalance } from "./domain/ai-balance";
import { AiGate } from "./domain/ai-gate";
import { AiRunner } from "./domain/ai-runner";
import { Chats } from "./domain/chats";
import { ChatController } from "./features/chat/chat.controller";

/** Public surface for other modules (they import only this file). */
export { AI_SETTING_ID, AiGate, type AiGateState, utcDay } from "./domain/ai-gate";
export { AiBalance } from "./domain/ai-balance";
export { AiRunner } from "./domain/ai-runner";
export { aiRules } from "./retention";
export { type AiPrices, pricesFrom } from "./domain/ai-cost-rules";
export { Chats } from "./domain/chats";

/**
 * AI actions and the workspace chat (docs/features/ai-and-chat.md). Every AI action runs through
 * AiRunner: the text model is the TEXT_MODEL port, chosen by config, so the provider is switched
 * without touching this module.
 */
@Module({
  imports: [FlagsModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [ChatController],
  providers: [AiGate, AiBalance, AiRunner, Chats],
  exports: [AiRunner, AiGate, AiBalance],
})
export class AiModule {}
