import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { AiRunner } from "@/modules/core/ai/ai.module";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { type BriefDraftDto, BriefEvent, DRAFT_MAX_TOKENS, DRAFT_SYSTEM, DRAFT_TEXT_MIN, draftFrom, draftIsEmpty } from "@/modules/core/brief/brief.module";

/** The action's name in the ledger, the AI call records and the admin's numbers. */
export const BRIEF_DRAFT_ACTION = "brief.draft";

const failed = () => new AppException(ErrorCode.brief_draft_failed, HttpStatus.UNPROCESSABLE_ENTITY, "Nothing usable came back for a draft");
const tooShort = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "text", rule: "minLength" }]);

/**
 * The shortcut "Tell us about your business" (docs/features/workspace-brief.md): one AI action
 * turns the person's own words into a draft of the sections. Nothing is saved here. The text and
 * the draft are never logged.
 */
@Injectable()
export class BriefDraftService {
  constructor(
    private readonly runner: AiRunner,
    private readonly counters: DailyCounters,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BriefDraftService.name);
  }

  async draft(caller: Membership, userId: string, text: string, signal: AbortSignal): Promise<BriefDraftDto> {
    const description = text.trim();
    if (description.length < DRAFT_TEXT_MIN) throw tooShort();
    const base = { accountId: caller.accountId, workspaceId: caller.workspaceId, userId };

    // Refused before anything is sent: `ai_unavailable`, `plan_required` or `credits_exhausted`.
    const started = await this.runner.start({
      accountId: caller.accountId,
      workspaceId: caller.workspaceId!,
      action: BRIEF_DRAFT_ACTION,
      turns: [
        { role: "system", content: DRAFT_SYSTEM },
        { role: "user", content: description },
      ],
      maxOutputTokens: DRAFT_MAX_TOKENS,
    });
    const outcome = await started.run(signal, () => undefined);
    const draft = outcome.status === "complete" ? draftFrom(outcome.text) : null;
    if (!draft || draftIsEmpty(draft)) {
      this.logger.warn({ event: BriefEvent.draftFailed, ...base, status: outcome.status, finish: outcome.finish, credits: outcome.credits }, "Brief draft failed");
      await this.counters.add("brief_drafts_failed");
      throw failed();
    }
    await this.counters.add("brief_drafts_used");
    const sections = (["business", "audience", "voice", "goals", "rules"] as const).filter((section) => draft[section] !== null);
    this.logger.info({ event: BriefEvent.drafted, ...base, sections, products: draft.products.length, credits: outcome.credits }, "Brief drafted");
    return { ...draft, credits: outcome.credits };
  }
}
