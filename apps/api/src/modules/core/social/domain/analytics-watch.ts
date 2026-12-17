import { Injectable } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { HISTORY_STATES } from "./analytics-rules";
import { NOT_READ_HOURS, type SocialAnalyticsDto } from "./analytics-watch.dto";

/** The failed histories listed for staff at once. */
const FAILED_SHOWN = 100;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Social analytics as staff see it (docs/features/social-analytics.md, Admin monitoring and
 * controls): where the histories stand, channels read late, the last two days' reads, what is
 * stored, and the histories that failed. Counts, ids, channels and states only: never a post's
 * text, a handle or a picture's address.
 */
@Injectable()
export class AnalyticsWatch {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
  ) {}

  async numbers(): Promise<SocialAnalyticsDto> {
    const late = new Date(this.clock.now().getTime() - NOT_READ_HOURS * HOUR_MS);
    const [histories, notRead, counted, posts, postDays, channelDays, pictures, failed] = await Promise.all([
      this.prisma.socialAccount.groupBy({ by: ["historyState"], _count: { _all: true } }),
      // Never read counts once the account has been connected that long.
      this.prisma.socialAccount.count({ where: { state: "connected", OR: [{ numbersReadAt: { lt: late } }, { numbersReadAt: null, connectedAt: { lt: late } }] } }),
      this.counters.read(2),
      this.prisma.channelPost.count(),
      this.prisma.channelPostDay.count(),
      this.prisma.channelDay.count(),
      this.prisma.workspaceFile.aggregate({ where: { kind: "channel_picture", status: "ready" }, _count: { _all: true }, _sum: { sizeBytes: true } }),
      this.prisma.socialAccount.findMany({
        where: { historyState: "failed" },
        orderBy: [{ historyEndedAt: "desc" }, { id: "asc" }],
        take: FAILED_SHOWN,
        select: { id: true, workspaceId: true, channel: true, historyAttempts: true, historyEndedAt: true, workspace: { select: { name: true, accountId: true } } },
      }),
    ]);
    const count = new Map(histories.map((row) => [row.historyState, row._count._all]));
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    return {
      byHistory: HISTORY_STATES.map((state) => ({ state, accounts: count.get(state) ?? 0 })),
      notRead,
      notReadHours: NOT_READ_HOURS,
      readsDone: sum(counted.series.analytics_reads_done),
      readsFailed: sum(counted.series.analytics_reads_failed),
      picturesCopied: sum(counted.series.channel_pictures_stored),
      picturesRefused: sum(counted.series.channel_pictures_refused),
      posts,
      dailyRows: postDays + channelDays,
      pictures: pictures._count._all,
      pictureBytes: pictures._sum.sizeBytes ?? 0,
      failed: failed.map((account) => ({ socialAccountId: account.id, accountId: account.workspace.accountId, workspaceId: account.workspaceId, workspaceName: account.workspace.name, channel: account.channel, attempts: account.historyAttempts, endedAt: account.historyEndedAt })),
    };
  }
}
