import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { AiBalance } from "./domain/ai-balance";
import { FilesModule } from "@/modules/core/files/files.module";
import { AiGate } from "./domain/ai-gate";
import { AiMediaModels } from "./domain/ai-media-models";
import { MediaRunner } from "./domain/media-runner";
import { AiRates } from "./domain/ai-rates";
import { AiRunner } from "./domain/ai-runner";
import { AiSpendCheck } from "./domain/ai-spend-check";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { CampaignSummaries } from "./domain/campaign-summaries";
import { Campaigns } from "./domain/campaigns";
import { Chats } from "./domain/chats";
import { FeedbackTargets } from "./domain/feedback-targets";
import { OutputFeedbacks } from "./domain/output-feedback";

/** Public surface for other modules (they import only this file). */
export { AI_SETTING_ID, AiGate, type AiGateState, utcDay } from "./domain/ai-gate";
export { AiBalance } from "./domain/ai-balance";
export { AiRates, type RatesRead } from "./domain/ai-rates";
export { AiRunner } from "./domain/ai-runner";
export { AiMediaModels, MEDIA_KINDS, type MediaFactsRead } from "./domain/ai-media-models";
export { type ImageAction, type MediaAction, type MediaOutcome, type MediaRun, MediaRunner, type Model3dAction } from "./domain/media-runner";
export { AiSpendCheck } from "./domain/ai-spend-check";
export { aiRules } from "./retention";
export { Chats } from "./domain/chats";
export { CHOICES_NOTE, splitChoices } from "./domain/reply-choices";
export { MAKES_NOTE } from "./domain/team-makes";
export { CHAT_ACTIONS, CHAT_ROLE, REPLY_ACTION, SUMMARY_ACTION } from "./domain/campaign-rules";
export { Campaigns } from "./domain/campaigns";
export { FeedbackEvent } from "./domain/ai.events";

// For this module's features in the caller groups.
export { ChatConversationDetailDto, ChatConversationDto, ChatMessageDto, ChatPictureDto, ChatTextEventDto, SendChatMessageDto } from "./domain/chat.dto";
export { CampaignDto, CampaignListDto, CorrectSummaryDto, StartCampaignDto } from "./domain/campaign.dto";
export { GiveOutputFeedbackDto, MineQueryDto, MyOutputFeedbackListDto, OutputFeedbackDto } from "./domain/output-feedback.dto";
export { MINE_MAX, OutputFeedbacks } from "./domain/output-feedback";
export { type FeedbackTarget, FeedbackTargets, type RatedOutput, type ShownOutput } from "./domain/feedback-targets";
export { type MadeBy, madeBy } from "./domain/made-by";

/**
 * AI actions and the workspace chat (docs/features/ai-and-chat.md). Every AI action runs through
 * AiRunner: the text model is the TEXT_MODEL port, chosen by config, so the provider is switched
 * without touching this module.
 */
@Module({
  imports: [FlagsModule, AccountsModule, CustomerAuthModule, EntitlementsModule, FilesModule, BriefModule],
  providers: [AiGate, AiBalance, AiRates, AiMediaModels, AiSpendCheck, AiRunner, MediaRunner, Chats, Campaigns, CampaignSummaries, OutputFeedbacks, FeedbackTargets],
  exports: [AiGate, AiBalance, AiRates, AiMediaModels, AiSpendCheck, AiRunner, MediaRunner, Chats, Campaigns, OutputFeedbacks, FeedbackTargets],
})
export class AiModule {}
