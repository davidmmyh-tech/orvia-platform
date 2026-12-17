import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { SocialChannel } from "@/infra/providers/social/social.port";
import { type AnalyticsPeriod, type AnalyticsRange, dateOf, DAY_MS, type Numbers, numbersOf, rangeOf, SocialAccounts } from "@/modules/core/social/social.module";
import type { AnalyticsPostDto } from "./analytics.dto";

const accountSelect = { id: true, channel: true, state: true, historyState: true, numbersReadAt: true } as const satisfies Prisma.SocialAccountSelect;
export type ScopeAccount = Prisma.SocialAccountGetPayload<{ select: typeof accountSelect }>;

/** What a request is about: its days, and the workspace's channels (all of them, and those asked for). */
export interface Scope {
  now: Date;
  range: AnalyticsRange;
  all: ScopeAccount[];
  chosen: ScopeAccount[];
}

/** A post as the analytics answer it. */
export const postSelect = {
  id: true,
  accountId: true,
  channel: true,
  kind: true,
  publishedAt: true,
  text: true,
  url: true,
  fileId: true,
  postId: true,
  impressions: true,
  reach: true,
  views: true,
  likes: true,
  comments: true,
  shares: true,
  saves: true,
  clicks: true,
  averageWatchSeconds: true,
  completionRate: true,
  readAt: true,
  post: { select: { fileId: true, campaignId: true, campaign: { select: { title: true } } } },
} as const satisfies Prisma.ChannelPostSelect;
export type PostRow = Prisma.ChannelPostGetPayload<{ select: typeof postSelect }>;

export const postDto = (row: PostRow): AnalyticsPostDto => ({
  id: row.id,
  channel: row.channel,
  kind: row.kind,
  publishedAt: row.publishedAt,
  text: row.text,
  url: row.url,
  // Our own post shows the picture it went out with; one made elsewhere, the copy of the channel's.
  fileId: row.post?.fileId ?? row.fileId,
  postId: row.postId,
  campaignId: row.post?.campaignId ?? null,
  campaignTitle: row.post?.campaign.title ?? null,
  ...numbersOf(row),
  averageWatchSeconds: row.averageWatchSeconds,
  completionRate: row.completionRate,
  readAt: row.readAt,
});

/** Highest first; a post without the number comes last. */
export const byNumber = (key: keyof Numbers & ("engagementRate" | "engagements" | "reach")) => (a: Numbers, b: Numbers) => (b[key] ?? -1) - (a[key] ?? -1);

/** The instants a range of days covers, for a column that holds an instant. */
export const instantsOf = (from: string, to: string) => ({ gte: dateOf(from), lt: new Date(dateOf(to).getTime() + DAY_MS) });

/**
 * Reads what every analytics answer starts from (docs/features/social-analytics.md, Routes):
 * whether analytics is open, the days asked for, and the workspace's channels. Refuses with
 * `social_closed` and `analytics_range`.
 */
@Injectable()
export class AnalyticsScope {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: SocialAccounts,
    private readonly clock: Clock,
  ) {}

  async of(workspaceId: string, asked: { period?: AnalyticsPeriod; from?: string; to?: string; channel?: SocialChannel }): Promise<Scope> {
    await this.accounts.open();
    const now = this.clock.now();
    const range = rangeOf(now, asked);
    if (!range) throw new AppException(ErrorCode.analytics_range, HttpStatus.BAD_REQUEST, "The range is not two days in order, at most 366 days apart");
    const all = await this.prisma.socialAccount.findMany({ where: { workspaceId }, orderBy: { channel: "asc" }, select: accountSelect });
    return { now, range, all, chosen: asked.channel ? all.filter((account) => account.channel === asked.channel) : all };
  }
}
