import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { FeatureFlags } from "../../../admin/flags/flags.module";
import { FeedbackEvent } from "./ai.events";
import type { OutputFeedbackDto } from "./output-feedback.dto";
import { canRate, type FeedbackInput, feedbackProblems, normaliseFeedback } from "./output-feedback-rules";

const own = { rating: true, reportReason: true, notes: true } as const;

/**
 * Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an
 * output they can open. One item per person per output. It changes nothing else, and is never
 * sent to a model.
 */
@Injectable()
export class OutputFeedbacks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OutputFeedbacks.name);
  }

  /** Rates a chat reply of the workspace, or changes the caller's rating of it. */
  async rateChatReply(workspaceId: string, userId: string, messageId: string, input: FeedbackInput): Promise<OutputFeedbackDto> {
    if (!(await this.flags.isEnabled("ai_feedback"))) throw new AppException(ErrorCode.ai_feedback_closed, HttpStatus.FORBIDDEN, "Feedback is off (flag ai_feedback)");
    const problems = feedbackProblems(input);
    if (problems.length > 0) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The feedback is not valid", problems);
    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, conversation: { workspaceId } },
      select: { id: true, role: true, status: true, credits: true, provider: true, model: true },
    });
    if (!message || !canRate(message)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such reply in this workspace");
    const data = normaliseFeedback(input);
    const now = this.clock.now();
    const key = { outputKind: "chat_reply", outputId: message.id, createdById: userId } as const;
    // The model, provider and credits are copied when the feedback is first given, and never rewritten.
    const saved = await this.prisma.outputFeedback.upsert({
      where: { outputKind_outputId_createdById: key },
      create: { ...key, workspaceId, action: "chat", model: message.model, provider: message.provider, credits: message.credits, ...data, createdAt: now, updatedAt: now },
      update: { ...data, updatedAt: now },
      select: { id: true, ...own },
    });
    // Never the notes: they are a person's words.
    this.logger.info({ event: FeedbackEvent.given, feedbackId: saved.id, workspaceId, rating: saved.rating, reported: saved.reportReason !== null }, "Output feedback given");
    return { rating: saved.rating, reportReason: saved.reportReason, notes: saved.notes };
  }

  /** The caller's own feedback on these chat replies, by reply id. */
  async mineOnChatReplies(userId: string, messageIds: string[]): Promise<Map<string, OutputFeedbackDto>> {
    if (messageIds.length === 0) return new Map();
    const rows = await this.prisma.outputFeedback.findMany({ where: { outputKind: "chat_reply", createdById: userId, outputId: { in: messageIds } }, select: { outputId: true, ...own } });
    return new Map(rows.map(({ outputId, ...feedback }) => [outputId, feedback]));
  }
}
