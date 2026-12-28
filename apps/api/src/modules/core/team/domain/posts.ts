import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files, VIDEO_KINDS } from "@/modules/core/files/files.module";
import { PostPublisher, type PublishReason, takesVideo } from "@/modules/core/social/social.module";
import type { PostDto, PostsDto, SavePostDto } from "./post.dto";
import { pictureForPost } from "./design-rules";
import { CALENDAR_DAYS_MAX, getsVideo, type PostChannel, plannedInstants, postsZone, splitPosts, videoTaskFor } from "./post-rules";
import { PostEvent } from "./team.events";

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such post");
const published = () => new AppException(ErrorCode.post_published, HttpStatus.CONFLICT, "A post that went out, or is going out, can no longer be changed");
const noVideo = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "video", rule: "exists" }]);
const badRange = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "to", rule: "range" }]);

const DAY_MS = 24 * 60 * 60 * 1000;
/** The most campaigns one sweep catches up. */
const CATCH_UP_MAX = 50;

/** The states a post can still be changed in: one that went out, or is going out, is left as it is. */
export const CHANGEABLE = ["scheduled", "failed", "missed"] as const;
/** The tasks that decide which video goes with which posts (videoTaskFor), each with its last draft's file. */
const chainSelect = { id: true, campaignId: true, role: true, status: true, waitsForId: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { fileId: true } } } as const;
type ChainRow = Prisma.CampaignTaskGetPayload<{ select: typeof chainSelect }>;

/**
 * The set of the Designer's task that waited for this Social manager's task, or that it waited for.
 * With none, the latest set made for no posts in particular, as a video of its own serves every
 * post of its campaign (videoTaskFor).
 */
const setFor = <P>(tasks: ReadonlyArray<{ id: string; role: string; waitsForId: string | null; drafts: ReadonlyArray<{ pictures: P[] }> }>, social: { id: string; waitsForId: string | null }): P[] => {
  const designers = tasks.filter((task) => task.role === "designer");
  const own = designers.find((task) => task.waitsForId === social.id || task.id === social.waitsForId);
  return (own ?? designers.findLast((task) => task.waitsForId === null && !tasks.some((each) => each.waitsForId === task.id)))?.drafts[0]?.pictures ?? [];
};

const postSelect = { id: true, campaignId: true, taskId: true, channel: true, caption: true, callToAction: true, hashtags: true, fileId: true, videoFileId: true, videoFile: { select: { status: true, kind: true, width: true, height: true, durationMs: true } }, scheduledAt: true, createdAt: true, publishState: true, publishReason: true, publishRetryAt: true, publishedAt: true, publishUrl: true, campaign: { select: { title: true } } } as const;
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
   * of the Designer task that waited for it, or that it waited for (pictureForPost). It happens once per task (the task keeps when), so a post a person removed
   * does not come back; a plan changed and approved again stores the posts of its new tasks, and
   * gives the posts it kept a picture made for them since (`attachPictures`). Every post is scheduled at once, with no step for
   * the person: when the Social manager planned it (plannedInstants), on the clock of whoever
   * approved last (`utcOffsetMinutes`; Egypt's when the worker stores them). The campaign's video, when it has one, goes on the posts
   * the rule names (`getsVideo`: every post of a video-first channel, and any other that has no
   * picture). A picture and a video a post uses are kept (`keepUsed`). Answers how many were stored.
   */
  async storeForCampaign(workspaceId: string, campaignId: string, utcOffsetMinutes?: number): Promise<number> {
    const now = this.clock.now();
    const planned = await this.planned(workspaceId, campaignId, utcOffsetMinutes, now);
    if (!planned) return 0;
    // Once per campaign: only the call that marks the plan stores, so two at once, or a later one, add nothing.
    const first = await this.prisma.campaignPlan.updateMany({ where: { campaignId, workspaceId, postsStoredAt: null }, data: { postsStoredAt: now } });
    if (first.count === 0) return 0;
    await this.prisma.campaignTask.updateMany({ where: { campaignId, workspaceId, role: "social", status: "approved", postsStoredAt: null }, data: { postsStoredAt: now } });
    await this.attachPictures(workspaceId, campaignId);
    if (planned.length === 0) return 0;
    const rows = planned.map((row) => ({ ...row, createdAt: now, updatedAt: now }));
    const { count } = await this.prisma.post.createMany({ data: rows, skipDuplicates: true });
    if (count > 0) this.logger.info({ event: PostEvent.stored, workspaceId, campaignId, posts: count, withVideo: rows.filter((row) => row.videoFileId).length }, "Campaign posts stored");
    await this.keepUsed(workspaceId, campaignId, [...new Set(rows.flatMap((row) => [row.fileId, row.videoFileId].filter((id): id is string => id !== null)))]);
    return count;
  }

  /**
   * The posts approving `taskId` would put on the calendar, when it is the campaign's last work:
   * the same posts the storing makes, the first to go out first, and what would stand in each one's way, as the calendar says it.
   */
  async previewOf(workspaceId: string, campaignId: string, taskId: string, utcOffsetMinutes?: number): Promise<Array<{ channel: PostChannel | null; at: Date; atOnce: boolean; reason: PublishReason | null }>> {
    const now = this.clock.now();
    const planned = ((await this.planned(workspaceId, campaignId, utcOffsetMinutes, now, taskId)) ?? []).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
    const standing = await this.publisher.standing(workspaceId, planned.map((post, index) => ({ ...post, id: String(index), publishState: "scheduled" as const, publishReason: null, publishRetryAt: null, publishedAt: null, publishUrl: null })));
    return planned.map((post, index) => ({ channel: post.channel, at: post.scheduledAt, atOnce: post.scheduledAt.getTime() === now.getTime(), reason: standing.get(String(index))?.reason ?? null }));
  }

  /** A campaign's posts from its approved drafts, or null while a task of it is not approved. `approving`: a task read as approved already, to say what its approval would do. */
  private async planned(workspaceId: string, campaignId: string, utcOffsetMinutes: number | undefined, now: Date, approving?: string) {
    const read = await this.prisma.campaignTask.findMany({
      where: { workspaceId, campaignId, status: { not: "cancelled" } },
      orderBy: { position: "asc" },
      select: { id: true, campaignId: true, role: true, status: true, waitsForId: true, postsStoredAt: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { text: true, fileId: true, pictures: { orderBy: { position: "asc" }, select: { fileId: true, forPosts: true } } } } },
    });
    const tasks = read.map((task) => (task.id === approving ? { ...task, status: "approved" as const } : task));
    if (tasks.length === 0 || tasks.some((task) => task.status !== "approved")) return null;
    const videoFor = await this.videosOf(workspaceId, tasks);
    return tasks
      .filter((task) => task.role === "social" && task.postsStoredAt === null && task.drafts[0])
      .flatMap((task) => {
        const split = splitPosts(task.drafts[0]!.text);
        const set = setFor(tasks, task);
        const times = plannedInstants(split, now, postsZone(now, utcOffsetMinutes));
        const video = videoFor(campaignId, task.id);
        return split.map((post, position) => {
          const fileId = pictureForPost(set, position + 1)?.fileId ?? null;
          const videoFileId = video && getsVideo({ channel: post.channel, hasPicture: fileId !== null }, takesVideo) ? video : null;
          return { workspaceId, campaignId, taskId: task.id, position, channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, scheduledAt: times[position]!, fileId, videoFileId };
        });
      });
  }

  /** Gives a campaign's posts that can still be changed the picture made for them since they were stored. One with no picture made for it keeps what it has. */
  private async attachPictures(workspaceId: string, campaignId: string): Promise<void> {
    const [tasks, posts] = await Promise.all([
      this.prisma.campaignTask.findMany({ where: { workspaceId, campaignId, status: "approved", role: { in: ["social", "designer"] } }, orderBy: { position: "asc" }, select: { id: true, role: true, waitsForId: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { pictures: { orderBy: { position: "asc" }, select: { fileId: true, forPosts: true } } } } } }),
      this.prisma.post.findMany({ where: { workspaceId, campaignId, publishState: { in: [...CHANGEABLE] } }, select: { id: true, taskId: true, position: true, fileId: true } }),
    ]);
    const given: string[] = [];
    for (const post of posts) {
      const social = tasks.find((task) => task.id === post.taskId);
      const fileId = social ? (pictureForPost(setFor(tasks, social), post.position + 1)?.fileId ?? null) : null;
      if (fileId === null || fileId === post.fileId) continue;
      const { count } = await this.prisma.post.updateMany({ where: { id: post.id, workspaceId, publishState: { in: [...CHANGEABLE] } }, data: { fileId, updatedAt: this.clock.now() } });
      if (count > 0) given.push(fileId);
    }
    if (given.length === 0) return;
    this.logger.info({ event: PostEvent.pictureAttached, workspaceId, campaignId, posts: given.length }, "Campaign pictures put on its posts");
    await this.keepUsed(workspaceId, campaignId, [...new Set(given)]);
  }

  /**
   * Puts a campaign's video on its posts when it was approved after they were stored
   * (docs/features/posts-and-calendar.md, A post's video): the same posts the storing would have
   * given it, among those that can still be changed. One that went out, or is going out, is never
   * touched; one that carries another video of the campaign gets this one. Answers how many.
   */
  async attachVideo(workspaceId: string, campaignId: string, fileId: string): Promise<number> {
    const [tasks, posts] = await Promise.all([
      this.prisma.campaignTask.findMany({ where: { workspaceId, campaignId, status: { not: "cancelled" }, role: { in: ["social", "designer", "video"] } }, orderBy: { position: "asc" }, select: chainSelect }),
      this.prisma.post.findMany({ where: { workspaceId, campaignId, publishState: { in: [...CHANGEABLE] }, OR: [{ videoFileId: null }, { videoFileId: { not: fileId } }] }, select: { id: true, taskId: true, channel: true, fileId: true } }),
    ]);
    if (posts.length === 0) return 0;
    const videoFor = await this.videosOf(workspaceId, tasks);
    const ids = posts.filter((post) => videoFor(campaignId, post.taskId) === fileId && getsVideo({ channel: post.channel, hasPicture: post.fileId !== null }, takesVideo)).map((post) => post.id);
    if (ids.length === 0) return 0;
    const { count } = await this.prisma.post.updateMany({ where: { id: { in: ids }, workspaceId, publishState: { in: [...CHANGEABLE] } }, data: { videoFileId: fileId, updatedAt: this.clock.now() } });
    if (count > 0) this.logger.info({ event: PostEvent.videoAttached, workspaceId, campaignId, fileId, posts: count }, "Campaign video put on its posts");
    await this.keepUsed(workspaceId, campaignId, [fileId]);
    return count;
  }

  /**
   * Which video goes with the posts of a Social manager's task, for the campaigns these tasks are
   * of: the approved Videographer's task of the same chain (videoTaskFor), when its last draft is
   * a ready video of the workspace. Null for none.
   */
  private async videosOf(workspaceId: string, tasks: readonly ChainRow[]): Promise<(campaignId: string, socialTaskId: string | null) => string | null> {
    const made = tasks.filter((task) => task.role === "video" && task.status === "approved" && task.drafts[0]?.fileId);
    const ready = await this.files.videosAmong(workspaceId, made.map((task) => task.drafts[0]!.fileId!));
    const usable = tasks.filter((task) => task.role !== "video" || (made.includes(task) && ready.has(task.drafts[0]!.fileId!)));
    return (campaignId, socialTaskId) => videoTaskFor(usable.filter((task) => task.campaignId === campaignId), socialTaskId)?.drafts[0]?.fileId ?? null;
  }

  /**
   * Keeps the pictures and the video a campaign's posts use (decided 2026-12-24): one the team
   * made is temporary and would be deleted within days, leaving a planned post with nothing to
   * show. The same saving as a person's, counted in the account's storage from now. Where storage
   * refuses it, the posts stay as they are and the file stays temporary, for a person to save once
   * there is room. A campaign's video is usually kept already, since its approval keeps it.
   */
  private async keepUsed(workspaceId: string, campaignId: string, fileIds: string[]): Promise<void> {
    for (const fileId of fileIds) {
      try {
        await this.files.keepAmong(workspaceId, [fileId], null);
      } catch (error) {
        this.logger.warn({ event: PostEvent.pictureNotKept, workspaceId, campaignId, fileId, errorCode: error instanceof AppException ? error.errorCode : "unknown" }, "A file a post uses was not kept");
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
   * missed one moved to a time still to come is scheduled again, as a new send. `video`: false
   * takes the video off (the picture then goes out), true puts the campaign's video back on
   * (refused under `video` when the campaign has none), left out changes nothing.
   */
  async save(workspaceId: string, postId: string, userId: string, input: SavePostDto): Promise<PostDto> {
    const now = this.clock.now();
    const video = input.video === true ? await this.campaignVideo(workspaceId, postId) : null;
    const change = { channel: input.channel, caption: input.caption, callToAction: input.callToAction, hashtags: input.hashtags, scheduledAt: input.scheduledAt, updatedAt: now, ...(input.video === undefined ? {} : { videoFileId: video }) };
    const ahead = input.scheduledAt.getTime() > now.getTime();
    const [again, plain] = await this.prisma.$transaction([
      this.prisma.post.updateMany({ where: { id: postId, workspaceId, publishState: { in: ahead ? ["failed", "missed"] : [] } }, data: { ...change, publishState: "scheduled", publishReason: null, publishRound: { increment: 1 }, publishAttempts: 0, providerPostRef: null, publishRetryAt: null } }),
      this.prisma.post.updateMany({ where: { id: postId, workspaceId, publishState: { in: ahead ? ["scheduled"] : ["scheduled", "failed", "missed"] } }, data: { ...change, publishRetryAt: null } }),
    ]);
    if (again.count + plain.count === 0) {
      if (await this.prisma.post.findFirst({ where: { id: postId, workspaceId }, select: { id: true } })) throw published();
      throw notFound();
    }
    this.logger.info({ event: PostEvent.saved, workspaceId, postId, userId, scheduledAgain: again.count > 0, ...(input.video === undefined ? {} : { video: input.video }) }, "Post saved");
    return this.get(workspaceId, postId);
  }

  /** The video of the post's campaign that can be put on it. Throws when there is no such post, or its campaign has no video for it. */
  private async campaignVideo(workspaceId: string, postId: string): Promise<string> {
    const post = await this.prisma.post.findFirst({ where: { id: postId, workspaceId }, select: { campaignId: true, taskId: true } });
    if (!post) throw notFound();
    const video = (await this.videosFor(workspaceId, [post.campaignId]))(post.campaignId, post.taskId);
    if (!video) throw noVideo();
    return video;
  }

  private async videosFor(workspaceId: string, campaignIds: string[]): Promise<(campaignId: string, socialTaskId: string | null) => string | null> {
    if (campaignIds.length === 0) return () => null;
    return this.videosOf(workspaceId, await this.prisma.campaignTask.findMany({ where: { workspaceId, campaignId: { in: campaignIds }, status: { not: "cancelled" }, role: { in: ["social", "designer", "video"] } }, orderBy: { position: "asc" }, select: chainSelect }));
  }

  async remove(workspaceId: string, postId: string, userId: string): Promise<void> {
    const { count } = await this.prisma.post.deleteMany({ where: { id: postId, workspaceId } });
    if (count === 0) throw notFound();
    this.logger.info({ event: PostEvent.removed, workspaceId, postId, userId }, "Post removed");
  }

  private async withPublish(workspaceId: string, posts: PostRow[]): Promise<PostDto[]> {
    const [standing, videoFor] = await Promise.all([this.publisher.standing(workspaceId, posts), this.videosFor(workspaceId, [...new Set(posts.map((post) => post.campaignId))])]);
    return posts.map((post) => {
      const file = post.videoFile;
      // Only a ready video with its size and length is one a post sends: anything else is answered as no video.
      const video = post.videoFileId && file?.status === "ready" && (VIDEO_KINDS as readonly string[]).includes(file.kind) && file.width && file.height && file.durationMs ? { fileId: post.videoFileId, width: file.width, height: file.height, durationMs: file.durationMs } : null;
      return { id: post.id, campaignId: post.campaignId, campaignTitle: post.campaign.title, channel: post.channel, caption: post.caption, callToAction: post.callToAction, hashtags: post.hashtags, fileId: post.fileId, video, videoAvailable: videoFor(post.campaignId, post.taskId) !== null, scheduledAt: post.scheduledAt, createdAt: post.createdAt, publish: standing.get(post.id)! };
    });
  }
}
