import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { AiRunner } from "./ai-runner";
import { ChatEvent } from "./ai.events";
import { CHAT_ROLE, chatWindow, cutToWords, SUMMARY_ACTION, SUMMARY_MAX_TOKENS, SUMMARY_MAX_WORDS, summaryTurns, unsummarised } from "./campaign-rules";

/** One summary at a time per campaign; the lock outlives the longest one. */
const LOCK_MS = 5 * 60 * 1000;

/**
 * Keeps a campaign's working summary up to date (docs/features/ai-and-chat.md, Campaigns): when
 * messages leave the window the model reads, they are folded into the summary by one AI action,
 * charged like any other. It never fails the reply it follows: a summary that could not be written
 * is written after the next exchange, from the same messages.
 */
@Injectable()
export class CampaignSummaries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CampaignSummaries.name);
  }

  async bringUpToDate(accountId: string, workspaceId: string, campaignId: string): Promise<void> {
    const lock = `campaign-summary:${campaignId}`;
    if ((await this.redis.set(lock, "1", "PX", LOCK_MS, "NX")) !== "OK") return;
    try {
      const campaign = await this.prisma.campaign.findFirst({
        where: { id: campaignId, workspaceId },
        select: { goal: true, summary: true, summarizedThroughId: true, conversation: { select: { messages: { where: { NOT: { role: "assistant", status: "failed" } }, orderBy: { createdAt: "asc" }, select: { id: true, role: true, content: true } } } } },
      });
      if (!campaign?.conversation) return;
      const pending = unsummarised(chatWindow(campaign.conversation.messages).before, campaign.summarizedThroughId);
      if (pending.length === 0) return;
      const started = await this.runner.start({ accountId, workspaceId, action: SUMMARY_ACTION, role: CHAT_ROLE, turns: summaryTurns(campaign.goal, campaign.summary, pending), maxOutputTokens: SUMMARY_MAX_TOKENS });
      // Not stopped with the reply's connection: the person may have left, and the summary is still owed.
      const outcome = await started.run(new AbortController().signal, () => undefined);
      const written = outcome.status === "complete" && outcome.text.trim() !== "";
      await this.prisma.campaign.update({
        where: { id: campaignId },
        data: { creditsUsed: { increment: outcome.credits }, ...(written ? { summary: cutToWords(outcome.text, SUMMARY_MAX_WORDS), summarizedThroughId: pending.at(-1)!.id } : {}) },
      });
      this.logger.info({ event: written ? ChatEvent.summarised : ChatEvent.summarySkipped, accountId, campaignId, status: outcome.status, credits: outcome.credits, messages: pending.length }, written ? "Campaign summary written" : "Campaign summary not written");
    } catch (err) {
      // Refused (no credits, the gate, no provider) or broken: the reply stands, and the summary waits for the next exchange.
      this.logger.warn({ event: ChatEvent.summarySkipped, accountId, campaignId, errorCode: err instanceof AppException ? err.errorCode : "unknown" }, "Campaign summary skipped");
    } finally {
      await this.redis.del(lock);
    }
  }
}
