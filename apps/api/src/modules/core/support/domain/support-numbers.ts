import { Injectable } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { median } from "./support-rules";
import type { SupportNumbersDto } from "./support.dto";

/** Started within this many days, for the median first reply. */
const FIRST_REPLY_DAYS = 7;

/** The support inbox's numbers for staff (support-chat.md, Monitoring): what waits on whom, the oldest wait, and how soon staff first answer. */
@Injectable()
export class SupportNumbers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async numbers(): Promise<SupportNumbersDto> {
    const since = new Date(this.clock.now().getTime() - FIRST_REPLY_DAYS * 24 * 60 * 60 * 1000);
    const [waitingOnStaff, unassigned, waitingOnMerchant, oldest, recent] = await Promise.all([
      this.prisma.supportConversation.count({ where: { status: "waiting_on_staff" } }),
      this.prisma.supportConversation.count({ where: { status: "waiting_on_staff", staffId: null } }),
      this.prisma.supportConversation.count({ where: { status: "waiting_on_merchant" } }),
      this.prisma.supportConversation.findFirst({ where: { status: "waiting_on_staff" }, orderBy: { statusSince: "asc" }, select: { statusSince: true } }),
      this.prisma.supportConversation.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, lines: { where: { staffId: { not: null }, internal: false }, orderBy: { createdAt: "asc" }, take: 1, select: { createdAt: true } } },
      }),
    ]);
    const firstReplies = recent.flatMap((c) => (c.lines[0] ? [(c.lines[0].createdAt.getTime() - c.createdAt.getTime()) / 60_000] : []));
    const middle = median(firstReplies);
    return { waitingOnStaff, unassigned, waitingOnMerchant, oldestWaitingSince: oldest?.statusSince.toISOString() ?? null, medianFirstReplyMinutes: middle === null ? null : Math.round(middle) };
  }
}
