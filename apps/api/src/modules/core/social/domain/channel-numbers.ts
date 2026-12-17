import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { SocialAccountDay, SocialChannelPost, SocialProvider } from "@/infra/providers/social/social.port";
import { Files } from "@/modules/core/files/files.module";
import { AnalyticsEvent } from "./analytics.events";
import { dateOf, dayOf, daysBefore, HISTORY_DAYS, HISTORY_POSTS, isRewritten, metricsChanged, metricsOf, MINUTE_MS, OWN_POSTS_READ, PICTURE_TRIES, READ_EVERY_MINUTES, READING_GAP_MINUTES, readFrom } from "./analytics-rules";

/** What a read needs of a connected account. */
export const syncSelect = {
  id: true,
  workspaceId: true,
  channel: true,
  accountRef: true,
  historyState: true,
  historyAttempts: true,
  historyStartedAt: true,
  historyImportRef: true,
  numbersReadAt: true,
  numbersFailures: true,
} as const satisfies Prisma.SocialAccountSelect;
export type SyncAccount = Prisma.SocialAccountGetPayload<{ select: typeof syncSelect }>;

/** The most pages of posts one read follows: HISTORY_POSTS at a hundred a page, with room for short pages. */
const MAX_PAGES = 20;

export interface ReadCounts {
  days: number;
  posts: number;
  pictures: number;
}

/**
 * Reads one channel's days and posts from the provider and keeps them
 * (docs/features/social-analytics.md, Main flow): the same code brings a history in and keeps it
 * up, so a read run twice writes the same rows. A day older than REWRITE_DAYS is never written
 * again; a post's numbers get a row for today only when they moved; a brought-in post's picture is
 * copied to our storage once. A post's text is never logged.
 */
@Injectable()
export class ChannelNumbers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: Files,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChannelNumbers.name);
  }

  /** Throws what the provider throws: the caller decides what a failure means for the account. */
  async read(provider: SocialProvider, account: SyncAccount): Promise<ReadCounts> {
    const now = this.clock.now();
    const today = dayOf(now);
    const days = await provider.accountDays({ accountRef: account.accountRef, from: readFrom(now, account.numbersReadAt), to: today });
    await this.keepDays(account, days, now);

    const found = await this.listed(provider, account, daysBefore(now, HISTORY_DAYS), today);
    const ours = await this.ourPosts(account, found);
    let pictures = 0;
    for (const post of found) if (await this.keepPost(provider, account, post, ours.get(post.postRef ?? ""), now)) pictures += 1;

    await this.keepReading(account, now);
    await this.prisma.socialAccount.updateMany({ where: { id: account.id }, data: { numbersReadAt: now, numbersDueAt: new Date(now.getTime() + READ_EVERY_MINUTES * MINUTE_MS), numbersFailures: 0 } });
    await this.counters.add("analytics_reads_done");
    this.logger.info({ event: AnalyticsEvent.numbersRead, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, days: days.length, posts: found.length, pictures }, "Channel numbers read");
    return { days: days.length, posts: found.length, pictures };
  }

  /** The channel's newest posts of the history's days, then the ones we published that the list did not hold. */
  private async listed(provider: SocialProvider, account: SyncAccount, from: string, to: string): Promise<SocialChannelPost[]> {
    const posts: SocialChannelPost[] = [];
    let cursor: string | null = null;
    for (let pages = 0; pages < MAX_PAGES && posts.length < HISTORY_POSTS; pages += 1) {
      const page: Awaited<ReturnType<SocialProvider["posts"]>> = await provider.posts({ accountRef: account.accountRef, from, to, cursor });
      posts.push(...page.posts);
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    const listed = posts.slice(0, HISTORY_POSTS);
    const seen = listed.flatMap((post) => (post.postRef ? [post.postRef] : []));
    const missing = await this.prisma.post.findMany({
      where: { workspaceId: account.workspaceId, channel: account.channel, publishState: "published", providerPostRef: { not: null, notIn: seen } },
      orderBy: { publishedAt: "desc" },
      take: OWN_POSTS_READ,
      select: { providerPostRef: true },
    });
    if (missing.length === 0) return listed;
    return [...listed, ...(await provider.postsByRef({ accountRef: account.accountRef, postRefs: missing.map((post) => post.providerPostRef!) }))];
  }

  /** Our own posts among those read, by the provider's id for them. */
  private async ourPosts(account: SyncAccount, found: SocialChannelPost[]): Promise<Map<string, { id: string; publishedAt: Date | null }>> {
    const refs = found.flatMap((post) => (post.postRef ? [post.postRef] : []));
    if (refs.length === 0) return new Map();
    const rows = await this.prisma.post.findMany({ where: { workspaceId: account.workspaceId, providerPostRef: { in: refs } }, select: { id: true, publishedAt: true, providerPostRef: true } });
    return new Map(rows.map((row) => [row.providerPostRef!, { id: row.id, publishedAt: row.publishedAt }]));
  }

  private async keepDays(account: SyncAccount, days: SocialAccountDay[], now: Date): Promise<void> {
    const row = (found: SocialAccountDay) => ({ followers: found.followers, posts: found.posts, ...found.metrics });
    const key = (found: SocialAccountDay) => ({ accountId: account.id, day: dateOf(found.day), workspaceId: account.workspaceId, channel: account.channel });
    const settled = days.filter((found) => !isRewritten(found.day, now));
    if (settled.length > 0) await this.prisma.channelDay.createMany({ data: settled.map((found) => ({ ...key(found), ...row(found) })), skipDuplicates: true });
    for (const found of days.filter((each) => isRewritten(each.day, now))) {
      await this.prisma.channelDay.upsert({ where: { accountId_day: { accountId: account.id, day: dateOf(found.day) } }, create: { ...key(found), ...row(found) }, update: row(found) });
    }
  }

  /** One post as it stands now. Answers whether its picture was copied by this call. */
  private async keepPost(provider: SocialProvider, account: SyncAccount, post: SocialChannelPost, ours: { id: string; publishedAt: Date | null } | undefined, now: Date): Promise<boolean> {
    // The simulator cannot say when a post of ours went out; we can.
    const publishedAt = post.publishedAt ?? ours?.publishedAt;
    if (!publishedAt) return false;
    // The provider's id for a post can change once it has read the post from the channel: it is found by what else names it.
    const existing = await this.prisma.channelPost.findFirst({
      where: { accountId: account.id, OR: [{ providerRef: post.ref }, ...(ours ? [{ postId: ours.id }] : []), ...(post.channelPostId ? [{ channelPostId: post.channelPostId }] : [])] },
      select: { id: true, fileId: true, pictureTries: true, impressions: true, reach: true, views: true, likes: true, comments: true, shares: true, saves: true, clicks: true },
    });
    const data = {
      providerRef: post.ref,
      channelPostId: post.channelPostId,
      postId: ours?.id ?? null,
      url: post.url,
      publishedAt,
      text: post.text,
      kind: post.kind,
      ...post.metrics,
      averageWatchSeconds: post.averageWatchSeconds,
      completionRate: post.completionRate,
      readAt: post.readAt,
      updatedAt: now,
    };
    const row = existing
      ? await this.prisma.channelPost.update({ where: { id: existing.id }, data, select: { id: true } })
      : await this.prisma.channelPost.create({ data: { ...data, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, createdAt: now }, select: { id: true } });
    if (!existing || metricsChanged(metricsOf(existing), post.metrics)) {
      const day = dateOf(dayOf(now));
      await this.prisma.channelPostDay.upsert({ where: { channelPostId_day: { channelPostId: row.id, day } }, create: { channelPostId: row.id, day, ...post.metrics }, update: post.metrics });
    }
    // Our own post shows the picture it was sent with.
    if (ours || !post.pictureRef || existing?.fileId || (existing?.pictureTries ?? 0) >= PICTURE_TRIES) return false;
    const fileId = await this.copyPicture(provider, account, post.pictureRef);
    await this.prisma.channelPost.update({ where: { id: row.id }, data: fileId ? { fileId } : { pictureTries: { increment: 1 } } });
    return fileId !== null;
  }

  /** The picture's bytes from the channel, checked and stored as ours. Null: not this time (the next read tries again, up to PICTURE_TRIES). */
  private async copyPicture(provider: SocialProvider, account: SyncAccount, pictureRef: string): Promise<string | null> {
    try {
      const bytes = await provider.picture(pictureRef);
      const fileId = bytes ? await this.files.storeChannelPicture(account.workspaceId, bytes) : null;
      await this.counters.add(fileId ? "channel_pictures_stored" : "channel_pictures_refused");
      if (!fileId) this.logger.warn({ event: AnalyticsEvent.pictureRefused, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, reason: bytes ? "not_a_picture" : "not_served" }, "A channel's picture was not copied");
      return fileId;
    } catch {
      // The provider's or the storage's failure is already logged where it happened.
      await this.counters.add("channel_pictures_refused");
      return null;
    }
  }

  /** Today as this read found it, for the Today view: not more often than READING_GAP_MINUTES. */
  private async keepReading(account: SyncAccount, now: Date): Promise<void> {
    const recent = await this.prisma.channelReading.findFirst({ where: { accountId: account.id, at: { gt: new Date(now.getTime() - READING_GAP_MINUTES * MINUTE_MS) } }, select: { id: true } });
    if (recent) return;
    const today = await this.prisma.channelDay.findUnique({ where: { accountId_day: { accountId: account.id, day: dateOf(dayOf(now)) } } });
    if (!today) return;
    await this.prisma.channelReading.create({ data: { accountId: account.id, at: now, followers: today.followers, ...metricsOf(today) } });
  }
}
