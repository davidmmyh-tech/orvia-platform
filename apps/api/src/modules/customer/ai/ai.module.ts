import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { CampaignsController } from "./features/campaigns/campaigns.controller";
import { ChatController } from "./features/chat/chat.controller";
import { ProposalsController } from "./features/proposals/proposals.controller";
import { SuggestionsController } from "./features/suggestions/suggestions.controller";
import { VoiceController } from "./features/voice/voice.controller";
import { WaitingController } from "./features/waiting/waiting.controller";
import { OutputFeedbackController } from "./features/output-feedback/output-feedback.controller";

/** Dashboard routes for campaigns, their chats and feedback on outputs. */
@Module({
  imports: [AiModule, FlagsModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [CampaignsController, ChatController, OutputFeedbackController, ProposalsController, SuggestionsController, VoiceController, WaitingController],
})
export class CustomerAiModule {}
