import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { SocialChannel, SocialMetrics } from "@/infra/providers/social/social.port";
import { dayOf, daysBefore, daysOf, metricsOf, RANGE_MAX_DAYS, SocialAccounts, totalOf } from "@/modules/core/social/social.module";
import type { AnalyticsCampaignDto, AnalyticsCampaignsDto, AnalyticsRangeQueryDto, CampaignNumbersDto } from "./analytics.dto";
import { AnalyticsScope, byNumber, postDto, postSelect } from "./analytics-scope.service";

const campaignSelect = {
  id: true,
  title: true,
  posts: { select: { channel: true, publishState: true, publishedAt: true, channelPost: { select: postSelect } } },
} as const satisfies Prisma.CampaignSelect;
type CampaignRow = Prisma.CampaignGetPayload<{ select: typeof campaignSelect }>;

/**
 * How campaigns do (docs/features/social-analytics.md, The pages): a campaign's numbers are the
 * sum of its own posts that went out, as they stand now.
 */
@Injectable()
export class AnalyticsCampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AnalyticsScope,
    private readonly accounts: SocialAccounts,
    private readonly clock: Clock,
  ) {}

  async list(workspaceId: string, query: AnalyticsRangeQueryDto): Promise<AnalyticsCampaignsDto> {
    const { range, chosen } = await this.scope.of(workspaceId, query);
    const channels = new Set(chosen.map((account) => account.channel));
    const rows = await this.prisma.campaign.findMany({ where: { workspaceId, posts: { some: {} } }, orderBy: { createdAt: "desc" }, select: campaignSelect });
    return { range, campaigns: rows.map((row) => this.numbers(row, (publishedAt, channel) => dayOf(publishedAt) >= range.from && dayOf(publishedAt) <= range.to && (!query.channel || (channel !== null && channels.has(channel))))) };
  }

  async one(workspaceId: string, campaignId: string): Promise<AnalyticsCampaignDto> {
    await this.accounts.open();
    const row = await this.prisma.campaign.findFirst({ where: { id: campaignId, workspaceId }, select: campaignSelect });
    if (!row) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such campaign");
    const read = row.posts.flatMap((post) => (post.channelPost ? [post.channelPost] : []));

    const byChannel = new Map<(typeof read)[number]["channel"], typeof read>();
    for (const post of read) byChannel.set(post.channel, [...(byChannel.get(post.channel) ?? []), post]);

    // Each post's numbers on a day are the last kept on or before it: a row is written only when they moved.
    const now = this.clock.now();
    const kept = await this.prisma.channelPostDay.findMany({ where: { channelPostId: { in: read.map((post) => post.id) } }, orderBy: { day: "asc" } });
    const first = kept[0] ? dayOf(kept[0].day) : null;
    const oldest = daysBefore(now, RANGE_MAX_DAYS - 1);
    const standing = new Map<string, SocialMetrics>();
    let next = 0;
    const days = first === null ? [] : daysOf(first, dayOf(now)).flatMap((day) => {
      for (; next < kept.length && dayOf(kept[next]!.day) <= day; next += 1) standing.set(kept[next]!.channelPostId, metricsOf(kept[next]!));
      return day < oldest ? [] : [{ day, ...totalOf([...standing.values()]) }];
    });

    return {
      campaign: this.numbers(row, () => true),
      channels: [...byChannel.entries()].map(([channel, posts]) => ({ channel, posts: posts.length, ...totalOf(posts) })),
      days,
      posts: read.map(postDto).sort(byNumber("engagementRate")),
    };
  }

  private numbers(row: CampaignRow, counted: (publishedAt: Date, channel: SocialChannel | null) => boolean): CampaignNumbersDto {
    const published = row.posts.filter((post) => post.publishState === "published" && post.publishedAt !== null && counted(post.publishedAt, post.channel));
    return { campaignId: row.id, title: row.title, postsPlanned: row.posts.length, postsPublished: published.length, ...totalOf(published.flatMap((post) => (post.channelPost ? [post.channelPost] : []))) };
  }
}
