import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { changeOf, dateOf, dayOf, daysBefore, HISTORY_DAYS, meanOf, metricsOf, numbersOf, SocialAccounts } from "@/modules/core/social/social.module";
import type { AnalyticsPostDetailDto, AnalyticsPostDto, AnalyticsPostsPageDto, AnalyticsPostsQueryDto } from "./analytics.dto";
import { AnalyticsScope, instantsOf, postDto, postSelect } from "./analytics-scope.service";

const PAGE = 30;
/** The most posts one period is sorted from: four channels' histories, and a year of our own. */
const SORTED_MAX = 3000;

/**
 * The posts of a period and one post on its own (docs/features/social-analytics.md, The pages).
 * A post is sorted by numbers worked out from what was read (engagements, the rate), so a
 * period's posts are sorted here, not by the database: they are few (SORTED_MAX at most).
 */
@Injectable()
export class AnalyticsPostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AnalyticsScope,
    private readonly accounts: SocialAccounts,
    private readonly clock: Clock,
  ) {}

  async list(workspaceId: string, query: AnalyticsPostsQueryDto): Promise<AnalyticsPostsPageDto> {
    const { range, chosen } = await this.scope.of(workspaceId, query);
    const rows = await this.prisma.channelPost.findMany({
      where: { accountId: { in: chosen.map((account) => account.id) }, publishedAt: instantsOf(range.from, range.to), ...(query.campaignId ? { post: { campaignId: query.campaignId } } : {}) },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: SORTED_MAX,
      select: postSelect,
    });
    const sort = query.sort ?? "published";
    const way = query.order === "asc" ? 1 : -1;
    const value = (post: AnalyticsPostDto): number | null => (sort === "published" ? post.publishedAt.getTime() : post[sort]);
    const posts = rows.map(postDto).sort((a, b) => {
      const [left, right] = [value(a), value(b)];
      if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
      return (left - right) * way;
    });
    const start = Math.max(0, Number.parseInt(query.cursor ?? "0", 10) || 0);
    const end = start + PAGE;
    return { range, total: posts.length, items: posts.slice(start, end), nextCursor: end < posts.length ? String(end) : null };
  }

  /** How a post of ours stands on its channel, for the calendar. Not found until it went out and was read. */
  async own(workspaceId: string, postId: string): Promise<AnalyticsPostDto> {
    await this.accounts.open();
    const row = await this.prisma.channelPost.findFirst({ where: { postId, workspaceId }, select: postSelect });
    if (!row) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "The post has no numbers");
    return postDto(row);
  }

  async one(workspaceId: string, channelPostId: string): Promise<AnalyticsPostDetailDto> {
    await this.accounts.open();
    const row = await this.prisma.channelPost.findFirst({ where: { id: channelPostId, workspaceId }, select: { ...postSelect, days: { orderBy: { day: "asc" } } } });
    if (!row) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such post");
    const post = postDto(row);
    // Its channel's usual: the other posts of the days a history covers.
    const others = await this.prisma.channelPost.findMany({
      where: { accountId: row.accountId, id: { not: row.id }, publishedAt: { gte: dateOf(daysBefore(this.clock.now(), HISTORY_DAYS)) } },
      select: { impressions: true, reach: true, views: true, likes: true, comments: true, shares: true, saves: true, clicks: true },
    });
    const usual = others.map(numbersOf);
    const mean = { reach: meanOf(usual.map((each) => each.reach)), engagements: meanOf(usual.map((each) => each.engagements)), engagementRate: meanOf(usual.map((each) => each.engagementRate)) };
    return {
      post,
      days: row.days.map((day) => ({ day: dayOf(day.day), ...numbersOf(metricsOf(day)) })),
      usual: { posts: usual.length, ...mean, reachChange: changeOf(post.reach, mean.reach), engagementsChange: changeOf(post.engagements, mean.engagements), engagementRateChange: changeOf(post.engagementRate, mean.engagementRate) },
    };
  }
}
