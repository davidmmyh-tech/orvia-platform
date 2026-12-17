import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import type { SocialMetrics } from "@/infra/providers/social/social.port";
import { AnalyticsRequests, BEST_TIMES_MIN_POSTS, type ChannelPeriod, dateOf, dayOf, daysOf, meanOf, metricsOf, numbersOf, rateOf, sumMetrics, tilesOf, timeCells, totalOf } from "@/modules/core/social/social.module";
import type { AnalyticsOverviewDto, AnalyticsPatternsDto, AnalyticsPatternsQueryDto, AnalyticsRangeQueryDto } from "./analytics.dto";
import { AnalyticsScope, byNumber, instantsOf, postDto, postSelect, type ScopeAccount } from "./analytics-scope.service";

const BEST_POSTS = 5;

type DayRow = SocialMetrics & { accountId: string; day: Date; followers: number | null };

/**
 * The overview of a workspace's channels over a period, and what its posts have in common
 * (docs/features/social-analytics.md, The pages). It reads the days and posts that were kept and
 * leaves every sum and rate to the shared rules (analytics-numbers.ts).
 */
@Injectable()
export class AnalyticsOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AnalyticsScope,
    private readonly requests: AnalyticsRequests,
  ) {}

  async overview(workspaceId: string, query: AnalyticsRangeQueryDto): Promise<AnalyticsOverviewDto> {
    const { now, range, all, chosen } = await this.scope.of(workspaceId, query);
    const ids = all.map((account) => account.id);
    const chosenIds = new Set(chosen.map((account) => account.id));
    const endsToday = range.to === dayOf(now);
    const [rows, posts, readings, refreshAt] = await Promise.all([
      this.prisma.channelDay.findMany({ where: { accountId: { in: ids }, day: { gte: dateOf(range.previousFrom), lte: dateOf(range.to) } }, orderBy: { day: "asc" } }),
      this.prisma.channelPost.findMany({ where: { accountId: { in: ids }, publishedAt: instantsOf(range.previousFrom, range.to) }, select: postSelect }),
      endsToday ? this.prisma.channelReading.findMany({ where: { accountId: { in: [...chosenIds] }, at: { gte: dateOf(range.to) } }, orderBy: { at: "asc" } }) : [],
      this.requests.refreshAt(workspaceId),
    ]);
    const current = posts.filter((post) => dayOf(post.publishedAt) >= range.from);

    /** One channel over some days. */
    const period = (account: ScopeAccount, from: string, to: string): ChannelPeriod => {
      const own = rows.filter((row) => row.accountId === account.id && dayOf(row.day) >= from && dayOf(row.day) <= to);
      return {
        channel: account.channel,
        metrics: sumMetrics(own),
        followers: own.findLast((row) => row.followers !== null)?.followers ?? null,
        posts: posts.filter((post) => post.accountId === account.id && dayOf(post.publishedAt) >= from && dayOf(post.publishedAt) <= to).length,
      };
    };
    const during = (account: ScopeAccount) => period(account, range.from, range.to);
    const before = (account: ScopeAccount) => period(account, range.previousFrom, range.previousTo);

    // Followers on a day the channel gave none: its last known count, from the days before the range too.
    const known = new Map<string, number>();
    const byDay = new Map<string, DayRow[]>();
    for (const row of rows) {
      if (!chosenIds.has(row.accountId)) continue;
      const day = dayOf(row.day);
      if (day < range.from) {
        if (row.followers !== null) known.set(row.accountId, row.followers);
        continue;
      }
      byDay.set(day, [...(byDay.get(day) ?? []), row]);
    }
    const days = daysOf(range.from, range.to).map((day) => {
      const found = byDay.get(day) ?? [];
      for (const row of found) if (row.followers !== null) known.set(row.accountId, row.followers);
      return { day, ...totalOf(found), followers: known.size === 0 ? null : [...known.values()].reduce((sum, count) => sum + count, 0), posts: current.filter((post) => chosenIds.has(post.accountId) && dayOf(post.publishedAt) === day).length };
    });

    const channelOf = new Map(all.map((account) => [account.id, account.channel]));
    return {
      range,
      channels: all.map((account) => ({ channel: account.channel, state: account.state, historyState: account.historyState, numbersReadAt: account.numbersReadAt, tiles: tilesOf([during(account)], [before(account)]) })),
      tiles: tilesOf(chosen.map(during), chosen.map(before)),
      days,
      followers: chosen.map((account) => ({
        channel: account.channel,
        points: rows.flatMap((row) => (row.accountId === account.id && row.followers !== null && dayOf(row.day) >= range.from ? [{ day: dayOf(row.day), followers: row.followers }] : [])),
      })),
      readings: readings.map((reading) => ({ channel: channelOf.get(reading.accountId)!, at: reading.at, followers: reading.followers, ...numbersOf(metricsOf(reading)) })),
      bestPosts: current
        .filter((post) => chosenIds.has(post.accountId))
        .map(postDto)
        .filter((post) => post.engagementRate !== null)
        .sort(byNumber("engagementRate"))
        .slice(0, BEST_POSTS),
      refreshAt,
    };
  }

  async patterns(workspaceId: string, query: AnalyticsPatternsQueryDto): Promise<AnalyticsPatternsDto> {
    const { range, chosen } = await this.scope.of(workspaceId, query);
    const posts = await this.prisma.channelPost.findMany({
      where: { accountId: { in: chosen.map((account) => account.id) }, publishedAt: instantsOf(range.from, range.to) },
      select: { kind: true, publishedAt: true, impressions: true, reach: true, views: true, likes: true, comments: true, shares: true, saves: true, clicks: true },
    });
    const kinds = new Map<(typeof posts)[number]["kind"], typeof posts>();
    for (const post of posts) kinds.set(post.kind, [...(kinds.get(post.kind) ?? []), post]);
    return {
      range,
      posts: posts.length,
      timesMinPosts: BEST_TIMES_MIN_POSTS,
      times: posts.length < BEST_TIMES_MIN_POSTS ? [] : timeCells(posts.map((post) => ({ publishedAt: post.publishedAt, metrics: post })), query.utcOffsetMinutes ?? 0),
      kinds: [...kinds.entries()]
        .map(([kind, of]) => ({ kind, posts: of.length, averageReach: meanOf(of.map((post) => post.reach)), engagementRate: meanOf(of.map((post) => rateOf(post).engagementRate)) }))
        .sort((a, b) => b.posts - a.posts),
    };
  }
}
