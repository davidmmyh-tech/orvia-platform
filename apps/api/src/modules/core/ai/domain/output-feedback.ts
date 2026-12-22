import { HttpStatus, Injectable, type OnModuleInit } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { OutputKind } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { FeedbackEvent } from "./ai.events";
import { FeedbackTargets } from "./feedback-targets";
import type { OutputFeedbackDto } from "./output-feedback.dto";
import { canRate, type FeedbackInput, feedbackProblems, normaliseFeedback } from "./output-feedback-rules";

const own = { rating: true, reportReason: true, notes: true } as const;
/** How many outputs one ask for the caller's own feedback may name. */
export const MINE_MAX = 100;

/**
 * Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an
 * output they can open, of any kind the team makes. One item per person per output. It changes
 * nothing else, and is never sent to a model.
 */
@Injectable()
export class OutputFeedbacks implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly targets: FeedbackTargets,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OutputFeedbacks.name);
  }

  /** A chat reply is this module's own kind. */
  onModuleInit(): void {
    this.targets.register("chat_reply", {
      find: async (workspaceId, id) => {
        const message = await this.prisma.chatMessage.findFirst({ where: { id, conversation: { workspaceId } }, select: { role: true, status: true, credits: true, provider: true, model: true } });
        return message && canRate(message) ? { action: "chat", role: null, credits: message.credits, model: message.model, provider: message.provider } : null;
      },
      show: (id) => this.prisma.chatMessage.findUnique({ where: { id }, select: { content: true, status: true, createdAt: true } }),
      asked: async (id) => {
        const reply = await this.prisma.chatMessage.findUnique({ where: { id }, select: { conversationId: true, createdAt: true } });
        if (!reply) return null;
        const asked = await this.prisma.chatMessage.findFirst({ where: { conversationId: reply.conversationId, role: "user", createdAt: { lte: reply.createdAt } }, orderBy: { createdAt: "desc" }, select: { content: true } });
        return asked?.content ?? null;
      },
    });
  }

  /** Rates an output of the workspace, or changes the caller's rating of it. */
  async rate(workspaceId: string, userId: string, kind: OutputKind, outputId: string, input: FeedbackInput): Promise<OutputFeedbackDto> {
    if (!(await this.flags.isEnabled("ai_feedback"))) throw new AppException(ErrorCode.ai_feedback_closed, HttpStatus.FORBIDDEN, "Feedback is off (flag ai_feedback)");
    const problems = feedbackProblems(input);
    if (problems.length > 0) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The feedback is not valid", problems);
    const output = await this.targets.of(kind)?.find(workspaceId, outputId);
    if (!output) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such output in this workspace");
    const data = normaliseFeedback(input);
    const now = this.clock.now();
    const key = { outputKind: kind, outputId, createdById: userId } as const;
    // What made it is copied when the feedback is first given, and never rewritten.
    const saved = await this.prisma.outputFeedback.upsert({
      where: { outputKind_outputId_createdById: key },
      create: { ...key, workspaceId, ...output, ...data, createdAt: now, updatedAt: now },
      update: { ...data, updatedAt: now },
      select: { id: true, ...own },
    });
    // Never the notes: they are a person's words.
    this.logger.info({ event: FeedbackEvent.given, feedbackId: saved.id, workspaceId, kind, rating: saved.rating, reported: saved.reportReason !== null }, "Output feedback given");
    return { rating: saved.rating, reportReason: saved.reportReason, notes: saved.notes };
  }

  /** The caller's own feedback on these outputs of one kind, by output id. Only the workspace's own items. */
  async mine(workspaceId: string, userId: string, kind: OutputKind, outputIds: readonly string[]): Promise<Map<string, OutputFeedbackDto>> {
    if (outputIds.length === 0) return new Map();
    const rows = await this.prisma.outputFeedback.findMany({ where: { workspaceId, outputKind: kind, createdById: userId, outputId: { in: [...outputIds] } }, select: { outputId: true, ...own } });
    return new Map(rows.map(({ outputId, ...feedback }) => [outputId, feedback]));
  }
}
