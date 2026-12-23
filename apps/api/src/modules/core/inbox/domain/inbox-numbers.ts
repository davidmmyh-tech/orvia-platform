import { Injectable } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ASK_CONTACT_AFTER_MINUTES } from "./chat-rules";
import type { InboxNumbersDto } from "./inbox.dto";

/** How far back the counts of what came in reach. */
export const NUMBERS_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Stores' messages and chats across every store, for staff (docs/features/sites/messages.md):
 * counts only. Nothing a shopper wrote, sent or left is read here.
 */
@Injectable()
export class InboxNumbers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async numbers(): Promise<InboxNumbersDto> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - NUMBERS_DAYS * DAY);
    // Waiting as the dashboard says it: open, the shopper's line last, unanswered past the ask.
    const waitedFrom = new Date(now.getTime() - ASK_CONTACT_AFTER_MINUTES * 60_000);
    const [messages, chats, unanswered, chatOn] = await Promise.all([
      this.prisma.storeMessage.count({ where: { createdAt: { gte: since } } }),
      this.prisma.storeChat.count({ where: { createdAt: { gte: since } } }),
      this.prisma.storeChat.count({ where: { status: "open", waitingSince: { lte: waitedFrom } } }),
      this.prisma.storeChatSettings.count({ where: { enabled: true } }),
    ]);
    return { days: NUMBERS_DAYS, messages, chats, unanswered, chatOn };
  }
}
