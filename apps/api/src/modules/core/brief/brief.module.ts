import { Module } from "@nestjs/common";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Briefs } from "./domain/briefs";

/** Public surface for other modules (they import only this file). */
export { briefIncomplete, Briefs } from "./domain/briefs";
export { compileBrief } from "./domain/brief-compiler";
export { BRIEF_CHANNELS, type BriefChannel } from "./domain/brief-rules";
export { BriefEvent } from "./domain/brief.events";
export { briefRules } from "./retention";
export { DRAFT_MAX_TOKENS, DRAFT_SYSTEM, DRAFT_TEXT_MIN, draftFrom, draftIsEmpty, fillFrom, firstJsonObject, isWholeProduct } from "./domain/brief-draft-rules";
export {
  BriefAudienceDto,
  BriefBusinessDto,
  BriefChannelsDto,
  BriefDraftDto,
  BriefDto,
  BriefGoalsDto,
  BriefProductDto,
  BriefProductInputDto,
  BriefRulesDto,
  BriefVoiceDto,
  DraftBriefDto,
} from "./domain/brief.dto";

/**
 * The workspace brief (docs/features/workspace-brief.md): what a business tells its team once.
 * It has no AI of its own, so whatever runs agents can import it without a cycle; the shortcut
 * that drafts a brief with a model lives with the dashboard's routes (modules/customer/brief).
 */
@Module({
  imports: [FlagsModule, BrandModule],
  providers: [Briefs],
  exports: [Briefs],
})
export class BriefModule {}
