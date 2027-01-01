import { Module } from "@nestjs/common";
import { AutoApprovals } from "./domain/auto-approvals";
import { OwnSkills } from "./domain/own-skills";
import { ProposalKinds } from "./domain/proposal-kinds";
import { Proposals } from "./domain/proposals";
import { ChatCompaction } from "./domain/chat-compaction";
import { CampaignReaders } from "./domain/campaign-readers";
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
import { ChatSummaries } from "./domain/chat-summaries";
import { Campaigns } from "./domain/campaigns";
import { Chats } from "./domain/chats";
import { FeedbackTargets } from "./domain/feedback-targets";
import { Suggestions } from "./domain/suggestions";
import { VoiceMessages } from "./domain/voice-messages";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { RunningReplies } from "./domain/running-replies";
import { WaitingWork } from "./domain/waiting-work";
import { WorkspaceReaders } from "./domain/workspace-readers";
import { OutputFeedbacks } from "./domain/output-feedback";

/** Public surface for other modules (they import only this file). */
export { AI_SETTING_ID, AiGate, type AiGateState, utcDay } from "./domain/ai-gate";
export { AiBalance } from "./domain/ai-balance";
export { AiRates, type RatesRead } from "./domain/ai-rates";
export { AiRunner } from "./domain/ai-runner";
export { AiMediaModels, MEDIA_KINDS, type MediaFactsRead } from "./domain/ai-media-models";
export { aiUnavailable } from "./domain/ai-runner";
export { AI_IMAGE_MAX_COUNT } from "./domain/ai-image-rules";
export { PICTURE_WORDS_RULE, WRITES_NO_WORDS } from "./domain/picture-words-rules";
export { type ImageAction, type MediaAction, type MediaOutcome, type MediaRun, MediaRunner, type MediaSoundOutcome, type MediaSoundState, type Model3dAction, VIDEO_CLIPS_MAX, VIDEO_JOIN_HOLD_MICRO_USD, VIDEO_MIX_HOLD_MICRO_USD, type VideoAction, type VideoSoundAction, type VideoSoundAsk } from "./domain/media-runner";
export { AiSpendCheck } from "./domain/ai-spend-check";
export { aiRules } from "./retention";
export { Chats } from "./domain/chats";
export { CHOICES_NOTE, splitChoices } from "./domain/reply-choices";
export { MAKES_NOTE, type SoundMade, soundMakesNote } from "./domain/team-makes";
export { type Drop, dropAt, type Dropped, droppedForLog, droppedLines, type DroppedPart, DROPPED_PARTS, droppedParts, readDroppedParts } from "./domain/dropped-rules";
export { CHAT_ACTIONS, CHAT_ROLE, nowNote, REPLY_ACTION, SUMMARY_ACTION, todayNote } from "./domain/chat-rules";
export { Campaigns } from "./domain/campaigns";
export { ChatEvent, FeedbackEvent } from "./domain/ai.events";

// For this module's features in the caller groups.
export { ChatConversationDetailDto, ChatConversationDto, ChatListDto, ChatMessageDto, ListChatsQueryDto, RenameChatDto, ChatPictureDto, ChatProposalDto, EditProposalDto, ProposalItemDto, ChatPreparingEventDto, ChatReadingEventDto, ChatTextEventDto, SendChatMessageDto } from "./domain/chat.dto";
export { CampaignDto, CampaignListDto, CorrectSummaryDto, StartCampaignDto } from "./domain/campaign.dto";
export { GiveOutputFeedbackDto, MineQueryDto, MyOutputFeedbackListDto, OutputFeedbackDto } from "./domain/output-feedback.dto";
export { MINE_MAX, OutputFeedbacks } from "./domain/output-feedback";
export { type FeedbackTarget, FeedbackTargets, type RatedOutput, type ShownOutput } from "./domain/feedback-targets";
export { type MadeBy, madeBy } from "./domain/made-by";
export { ChatCompaction } from "./domain/chat-compaction";
// The reading of a written block: for the tests of the kinds other modules register.
export { type SharedText, splitProposals } from "./domain/proposal-rules";
export { readWork } from "./domain/work-rules";
export { PROPOSAL_NOTES, type ProposalAsk, type ProposalKind, ProposalKinds, type ProposalNote, type ProposalResult } from "./domain/proposal-kinds";
export { Proposals } from "./domain/proposals";
export { RunningReplies } from "./domain/running-replies";
export { Suggestions, type SuggestionSource } from "./domain/suggestions";
export { isNamed, NEW_PRODUCT_DAYS, type Suggestion, SUGGEST_AHEAD_DAYS, weekOf } from "./domain/suggestion-rules";
export { SuggestionListDto } from "./domain/suggestions.dto";
export { VoiceMessages, VoiceTextDto } from "./domain/voice-messages";
export { WAITING_LISTED, type WaitingSource, WaitingWork } from "./domain/waiting-work";
export type { WaitingItem, WaitingState } from "./domain/waiting-rules";
export { WaitingListDto } from "./domain/waiting.dto";
export { AutoApprovals } from "./domain/auto-approvals";
export { type OwnSkill, type OwnSkillReader, OwnSkills } from "./domain/own-skills";
export { type Asker, asText, type WorkspaceReader, WorkspaceReaders } from "./domain/workspace-readers";

/**
 * AI actions and the workspace chat (docs/features/ai-and-chat.md). Every AI action runs through
 * AiRunner: the text model is the TEXT_MODEL port, chosen by config, so the provider is switched
 * without touching this module.
 */
@Module({
  imports: [FlagsModule, AccountsModule, CustomerAuthModule, EntitlementsModule, FilesModule, BriefModule, RealtimeModule],
  providers: [AiGate, AiBalance, AiRates, AiMediaModels, AiSpendCheck, AiRunner, MediaRunner, Chats, RunningReplies, Campaigns, ChatSummaries, OutputFeedbacks, FeedbackTargets, WorkspaceReaders, CampaignReaders, ChatCompaction, ProposalKinds, Proposals, WaitingWork, Suggestions, VoiceMessages, AutoApprovals, OwnSkills],
  exports: [AiGate, AiBalance, AiRates, AiMediaModels, AiSpendCheck, AiRunner, MediaRunner, Chats, RunningReplies, Campaigns, OutputFeedbacks, FeedbackTargets, WorkspaceReaders, ChatCompaction, ProposalKinds, Proposals, WaitingWork, Suggestions, VoiceMessages, AutoApprovals, OwnSkills],
})
export class AiModule {}
