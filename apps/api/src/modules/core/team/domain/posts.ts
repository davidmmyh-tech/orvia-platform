import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files } from "@/modules/core/files/files.module";
import { PostPublisher } from "@/modules/core/social/social.module";
import type { PostDto, PostsDto, SavePostDto } from "./post.dto";
import { pictureForPost } from "./design-rules";
import { CALENDAR_DAYS_MAX, plannedDays, plannedInstant, splitPosts } from "./post-rules";
import { PostEvent } from "./team.events";

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such post");
const published = () => new AppException(ErrorCode.post_published, HttpStatus.CONFLICT, "A post that went out, or is going out, can no longer be changed");
const badRange = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "to", rule: "range" }]);

const DAY_MS = 24 * 60 * 60 * 1000;
/** The most campaigns one sweep catches up. */
const CATCH_UP_MAX = 50;

const postSelect = { id: true, campaignId: true, channel: true, caption: true, callToAction: true, hashtags: true, fileId: true, scheduledAt: true, createdAt: true, publishState: true, publishReason: true, publishedAt: true, publishUrl: true, campaign: { select: { title: true } } } as const;
type PostRow = Prisma.PostGetPayload<{ select: typeof postSelect }>;

/**
 * A campaign's posts (docs/features/posts-and-calendar.md): stored once the campaign is created,
 * from the Social manager's approved drafts, in its parts and on the day it planned; a person
 * changes and moves them on the calendar. Sending them is the publisher's (modules/core/social);
 * each post is answered with its way out. A post's words are never logged.
 */
@Injectable()
export class Posts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: PostPublisher,
    private readonly files: Files,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Posts.name);
  }

  /**
   * Stores the campaign's posts once every task of it ended approved (cancelled ones aside): each
   * approved Social manager draft is split into its posts, each with its own picture from the set
   * of the Designer task that waited for it, or that it waited for (pictureForPost). It happens once per campaign (the plan keeps when),
   * so a post a person removed does not come back. Every post is scheduled at once, with no step for
   * the person: on the day the Social manager planned, or the day after the post before it
   * (plannedDays). Day 1 is tomorrow on the clock of whoever approved last (`utcOffsetMinutes`;
   * UTC when the worker stores them). A picture a post uses is kept (`keepUsed`). Answers how many
   * were stored.
   */
  async storeForCampaign(workspaceId: string, campaignId: string, utcOffsetMinutes = 0): Promise<number> {
    const tasks = await this.prisma.campaignTask.findMany({
      where: { workspaceId, campaignId, status: { not: "cancelled" } },
      orderBy: { position: "asc" },
      select: { id: true, role: true, status: true, waitsForId: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { text: true, pictures: { orderBy: { position: "asc" }, select: { fileId: true, forPosts: true } } } } },
    });
    if (tasks.length === 0 || tasks.some((task) => task.status !== "approved")) return 0;
    const now = this.clock.now();
    // Once per campaign: only the call that marks the plan stores, so two at once, or a later one, add nothing.
    const first = await this.prisma.campaignPlan.updateMany({ where: { campaignId, workspaceId, postsStoredAt: null }, data: { postsStoredAt: now } });
    if (first.count === 0) return 0;
    /** The set of the Designer task that waited for this task, or that it waited for. */
    const setFor = (taskId: string, waitsForId: string | null) => tasks.find((task) => task.role === "designer" && (task.waitsForId === taskId || task.id === waitsForId))?.drafts[0]?.pictures ?? [];
    const rows = tasks
      .filter((task) => task.role === "social" && task.drafts[0])
      .flatMap((task) => {
        const split = splitPosts(task.drafts[0]!.text);
        const set = setFor(task.id, task.waitsForId);
        const days = plannedDays(split);
        return split.map((post, position) => ({ workspaceId, campaignId, taskId: task.id, position, channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, scheduledAt: plannedInstant(now, utcOffsetMinutes, days[position]!.day, days[position]!.time), fileId: pictureForPost(set, position + 1)?.fileId ?? null, createdAt: now, updatedAt: now }));
      });
    if (rows.length === 0) return 0;
    const { count } = await this.prisma.post.createMany({ data: rows, skipDuplicates: true });
    if (count > 0) this.logger.info({ event: PostEvent.stored, workspaceId, campaignId, posts: count }, "Campaign posts stored");
    await this.keepUsed(workspaceId, campaignId, [...new Set(rows.flatMap((row) => (row.fileId ? [row.fileId] : [])))]);
    return count;
  }

  /**
   * Keeps the pictures a campaign's posts use (decided 2026-12-24): one the team made is temporary
   * and would be deleted within days, leaving a planned post with no picture. The same saving as a
   * person's, counted in the account's storage from now. Where storage refuses it, the posts stay
   * as they are and the picture stays temporary, for a person to save once there is room.
   */
  private async keepUsed(workspaceId: string, campaignId: string, fileIds: string[]): Promise<void> {
    for (const fileId of fileIds) {
      try {
        await this.files.keepAmong(workspaceId, [fileId], null);
      } catch (error) {
        this.logger.warn({ event: PostEvent.pictureNotKept, workspaceId, campaignId, fileId, errorCode: error instanceof AppException ? error.errorCode : "unknown" }, "A post's picture was not kept");
      }
    }
  }

  /**
   * Stores the posts of campaigns that are created and have none stored yet: ones created before
   * posts existed, or whose storing was missed. Run by the worker's sweep. Answers how many campaigns.
   */
  async catchUp(): Promise<number> {
    const plans = await this.prisma.campaignPlan.findMany({
      where: { status: "approved", postsStoredAt: null, campaign: { tasks: { some: { status: "approved" }, none: { status: { notIn: ["approved", "cancelled"] } } } } },
      select: { campaignId: true, campaign: { select: { workspaceId: true } } },
      take: CATCH_UP_MAX,
    });
    for (const plan of plans) await this.storeForCampaign(plan.campaign.workspaceId, plan.campaignId);
    return plans.length;
  }

  /** The posts planned for the days asked for, earliest first. */
  async list(workspaceId: string, from: Date, to: Date): Promise<PostsDto> {
    if (to.getTime() <= from.getTime() || to.getTime() - from.getTime() > CALENDAR_DAYS_MAX * DAY_MS) throw badRange();
    const posts = await this.prisma.post.findMany({ where: { workspaceId, scheduledAt: { gte: from, lt: to } }, orderBy: [{ scheduledAt: "asc" }, { position: "asc" }], select: postSelect });
    return { posts: await this.withPublish(workspaceId, posts) };
  }

  async get(workspaceId: string, postId: string): Promise<PostDto> {
    const post = await this.prisma.post.findFirst({ where: { id: postId, workspaceId }, select: postSelect });
    if (!post) throw notFound();
    return (await this.withPublish(workspaceId, [post]))[0]!;
  }

  /**
   * A person changes a post's channel and parts, and moves it to another day or time. A post
   * always has a day. One that went out, or is going out, is no longer changed. A failed or
   * missed one moved to a time still to come is scheduled again, as a new send.
   */
  async save(workspaceId: string, postId: string, userId: string, input: SavePostDto): Promise<PostDto> {
    const now = this.clock.now();
    const change = { channel: input.channel, caption: input.caption, callToAction: input.callToAction, hashtags: input.hashtags, scheduledAt: input.scheduledAt, updatedAt: now };
    const ahead = input.scheduledAt.getTime() > now.getTime();
    const [again, plain] = await this.prisma.$transaction([
      this.prisma.post.updateMany({ where: { id: postId, workspaceId, publishState: { in: ahead ? ["failed", "missed"] : [] } }, data: { ...change, publishState: "scheduled", publishReason: null, publishRound: { increment: 1 }, publishAttempts: 0, providerPostRef: null, publishRetryAt: null } }),
      this.prisma.post.updateMany({ where: { id: postId, workspaceId, publishState: { in: ahead ? ["scheduled"] : ["scheduled", "failed", "missed"] } }, data: { ...change, publishRetryAt: null } }),
    ]);
    if (again.count + plain.count === 0) {
      if (await this.prisma.post.findFirst({ where: { id: postId, workspaceId }, select: { id: true } })) throw published();
      throw notFound();
    }
    this.logger.info({ event: PostEvent.saved, workspaceId, postId, userId, scheduledAgain: again.count > 0 }, "Post saved");
    return this.get(workspaceId, postId);
  }

  async remove(workspaceId: string, postId: string, userId: string): Promise<void> {
    const { count } = await this.prisma.post.deleteMany({ where: { id: postId, workspaceId } });
    if (count === 0) throw notFound();
    this.logger.info({ event: PostEvent.removed, workspaceId, postId, userId }, "Post removed");
  }

  private async withPublish(workspaceId: string, posts: PostRow[]): Promise<PostDto[]> {
    const standing = await this.publisher.standing(workspaceId, posts);
    return posts.map((post) => ({ id: post.id, campaignId: post.campaignId, campaignTitle: post.campaign.title, channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, fileId: post.fileId, scheduledAt: post.scheduledAt, createdAt: post.createdAt, publish: standing.get(post.id)! }));
  }
}
