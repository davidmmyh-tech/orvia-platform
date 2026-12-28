import type { Readable } from "node:stream";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, type AuditActor, AuditLog, AuditTarget, staffActor, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderErrorCode, ProviderRejected } from "@/infra/providers/provider-error";
import { SOCIAL_CHANNELS, SOCIAL_COVER_CHANNELS, SOCIAL_PROVIDER, type SocialChannel, SocialErrorCode, type SocialPicture, type SocialPost, type SocialProvider, type SocialSlot, type SocialVideo, type SocialWebhookEvent } from "@/infra/providers/social/social.port";
import { LINK_CODE_LENGTH } from "@orvistra/templates";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { asJpeg, Files, madeByModel, VIDEO_KINDS, VIDEO_TYPE } from "@/modules/core/files/files.module";
import {
  type AccountFacts,
  blockerFor,
  CHANNEL_RULES,
  CHECK_AFTER_MINUTES,
  isTooLate,
  LATE_MINUTES,
  LOST_SEND_MINUTES,
  postText,
  PUBLISH_REASONS,
  PUBLISH_STATES,
  PUBLISHING_STUCK_MINUTES,
  type PublishReason,
  reasonForFailure,
  RETRY_AFTER_MINUTES,
  SEND_ATTEMPTS,
  takesStoreLink,
  type VideoFacts,
} from "./channel-rules";
import { PostLinks } from "./post-links";
import { SocialAccounts } from "./social-accounts";
import { assertWorkspaceInUse, IN_USE_WORKSPACE } from "@/modules/core/accounts/accounts.module";
import type { PostPublishDto, SocialNumbersDto } from "./social.dto";
import { SocialEvent } from "./social.events";

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such post");
const notSendable = () => new AppException(ErrorCode.post_not_sendable, HttpStatus.CONFLICT, "Only a failed or missed post is sent again");

const MINUTE_MS = 60_000;
/** The most posts one sweep sends, and the most it asks about. */
const SWEEP_SENDS = 50;
const SWEEP_CHECKS = 50;
const ATTENTION = 100;
/** The qualities a picture too large for its channel is tried at, best first. */
const JPEG_QUALITIES = [90, 75, 60] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const accountSelect = { channel: true, provider: true, accountRef: true, state: true, tiktokAudience: true, tiktokAllowComments: true } as const;
type AccountRow = Prisma.SocialAccountGetPayload<{ select: typeof accountSelect }>;

const fileFacts = { select: { width: true, height: true, status: true, kind: true } } as const;
const videoFileFacts = { select: { width: true, height: true, status: true, kind: true, durationMs: true, sizeBytes: true } } as const;
const sendSelect = { id: true, workspaceId: true, campaignId: true, channel: true, caption: true, callToAction: true, hashtags: true, fileId: true, videoFileId: true, publishRound: true, publishAttempts: true, file: fileFacts, videoFile: videoFileFacts } as const;
type SendRow = Prisma.PostGetPayload<{ select: typeof sendSelect }>;

/** A file as a post's video: ready, a video, and stored with its size and length. Null for anything else, which a post does not send. */
const videoFactsOf = (file: { width: number | null; height: number | null; status: string; kind: string; durationMs: number | null; sizeBytes: number } | null | undefined): VideoFacts | null =>
  file && file.status === "ready" && (VIDEO_KINDS as readonly string[]).includes(file.kind) && file.width && file.height && file.durationMs ? { width: file.width, height: file.height, durationMs: file.durationMs, sizeBytes: file.sizeBytes } : null;

/** Stands for a link's code where only the text's length matters: every code is as long. */
const ANY_CODE = "a".repeat(LINK_CODE_LENGTH);

/** What the calendar gives of a post to know what stands in its way. */
export interface StandingPost {
  id: string;
  channel: SocialChannel | null;
  caption: string;
  callToAction: string | null;
  hashtags: string[];
  fileId: string | null;
  videoFileId: string | null;
  scheduledAt: Date;
  /** Set on one a person sent again, or between two tries: the late rule is not for it. */
  publishRetryAt: Date | null;
  publishState: (typeof PUBLISH_STATES)[number];
  publishReason: string | null;
  publishedAt: Date | null;
  publishUrl: string | null;
}

const asReason = (value: string | null): PublishReason | null => ((PUBLISH_REASONS as readonly string[]).includes(value ?? "") ? (value as PublishReason) : null);

/**
 * Sends each post to its channel at its time (docs/features/social-publishing.md). The worker's
 * sweep finds what is due in Postgres; a post is taken by one sender only (its state goes from
 * `scheduled` to `publishing` in one update), and every try of one send carries the same key, so
 * a job run twice, or a try whose answer was lost, never posts twice. The provider's scheduler is
 * never used. A post's text, and an account's handle, are never logged.
 */
@Injectable()
export class PostPublisher {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SOCIAL_PROVIDER) private readonly provider: SocialSlot,
    private readonly accounts: SocialAccounts,
    private readonly files: Files,
    private readonly links: PostLinks,
    private readonly entitlements: Entitlements,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PostPublisher.name);
  }

  /**
   * Every minute, in the worker: posts whose time passed too long ago become `missed`, the due
   * ones are sent, and the ones still publishing are asked about. Nothing while publishing is off.
   * A locked workspace's posts are not sent (renewing-lines.md): one whose time passes meanwhile
   * becomes `missed` like any other, and a person sends it again once the workspace is unlocked.
   */
  async sweep(): Promise<{ missed: number; sent: number; checked: number }> {
    if (!(await this.accounts.isOpen())) return { missed: 0, sent: 0, checked: 0 };
    const now = this.clock.now();
    const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE_MS);

    // A post a person sent again, or one between tries, carries publishRetryAt: the late rule is not for it.
    const { count: missed } = await this.prisma.post.updateMany({ where: { publishState: "scheduled", publishRetryAt: null, scheduledAt: { lt: ago(LATE_MINUTES) } }, data: { publishState: "missed", publishReason: "missed", updatedAt: now } });
    if (missed > 0) this.logger.info({ event: SocialEvent.postsMissed, posts: missed }, "Posts missed their time");

    // A send whose answer never came (the worker stopped mid-call): tried again with the same key.
    await this.prisma.post.updateMany({ where: { publishState: "publishing", providerPostRef: null, publishStartedAt: { lt: ago(LOST_SEND_MINUTES) } }, data: { publishState: "scheduled", publishRetryAt: now, publishAttempts: { decrement: 1 }, updatedAt: now } });

    const due = await this.prisma.post.findMany({ where: { ...IN_USE_WORKSPACE, publishState: "scheduled", scheduledAt: { lte: now }, OR: [{ publishRetryAt: null }, { publishRetryAt: { lte: now } }] }, orderBy: { scheduledAt: "asc" }, take: SWEEP_SENDS, select: { id: true } });
    let sent = 0;
    for (const post of due) if (await this.sendSafely(post.id)) sent += 1;

    const waiting = await this.prisma.post.findMany({ where: { publishState: "publishing", providerPostRef: { not: null }, publishStartedAt: { lt: ago(CHECK_AFTER_MINUTES) } }, orderBy: { publishStartedAt: "asc" }, take: SWEEP_CHECKS, select: { id: true, providerPostRef: true } });
    let checked = 0;
    for (const post of waiting) {
      try {
        await this.settle(post.id, await this.provider!.post(post.providerPostRef!));
        checked += 1;
      } catch {
        // Asked again by the next sweep; the provider's failure is already logged (callProvider).
      }
    }
    if (missed + sent + checked > 0) this.logger.info({ event: SocialEvent.sweepDone, missed, sent, checked }, "Publishing sweep done");
    return { missed, sent, checked };
  }

  /** A person sends a failed or missed post again, now. */
  async sendAgain(workspaceId: string, postId: string, userId: string): Promise<void> {
    await this.again({ id: postId, workspaceId }, userActor(userId), AuditAction.postSentAgain);
  }

  /** Staff send a failed or missed post again, now. */
  async retry(postId: string, staffId: string): Promise<void> {
    await this.again({ id: postId }, staffActor(staffId), AuditAction.postRetried);
  }

  /** What the provider's webhook said: a post's answer, or an account that lost its sign-in. Safe to hear twice: a post that already has its answer is left alone. */
  async heard(event: SocialWebhookEvent): Promise<void> {
    if (!this.provider) return;
    if (event.kind === "account_disconnected") {
      await this.accounts.lostSignIn(event.accountRef);
      return;
    }
    if (event.kind !== "post") return;
    const answer = event.post ?? (await this.provider.post(event.postRef));
    // By our own id when the provider echoed it (the answer can come before the send's own answer is stored), else by the provider's.
    const post = await this.prisma.post.findFirst({ where: { OR: [...(answer.reference && UUID.test(answer.reference) ? [{ id: answer.reference }] : []), { providerPostRef: event.postRef }] }, select: { id: true } });
    if (post) await this.settle(post.id, answer);
  }

  /**
   * Each post's way out, for the calendar: its state, and for one still scheduled what stands in
   * its way now (the same rules the sender checks), so it can be fixed before its time. While
   * publishing is off nothing is said to stand in the way: nothing can be connected to fix it.
   */
  async standing(workspaceId: string, posts: readonly StandingPost[]): Promise<Map<string, PostPublishDto>> {
    const scheduled = posts.filter((post) => post.publishState === "scheduled");
    const open = scheduled.length > 0 && (await this.accounts.isOpen());
    // With no plan that includes marketing nothing goes live: that is what stands in the way first.
    const live = !open || (await this.entitlements.marketingFor(workspaceId));
    const fileIds = open ? [...new Set(scheduled.flatMap((post) => [post.fileId, post.videoFileId].filter((id): id is string => id !== null)))] : [];
    const [accounts, files, address] = await Promise.all([
      open ? this.prisma.socialAccount.findMany({ where: { workspaceId }, select: accountSelect }) : [],
      fileIds.length > 0 ? this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, status: "ready" }, select: { id: true, ...videoFileFacts.select } }) : [],
      open && scheduled.some((post) => takesStoreLink(post.channel)) ? this.links.address(workspaceId) : null,
    ]);
    const now = this.clock.now();
    const picture = new Map(files.map((file) => [file.id, { width: file.width, height: file.height }]));
    const video = new Map(files.flatMap((file) => (videoFactsOf(file) ? [[file.id, videoFactsOf(file)!] as const] : [])));
    return new Map(
      posts.map((post) => {
        const storeLink = address !== null && post.publishState === "scheduled" && takesStoreLink(post.channel);
        const text = postText(post, storeLink ? { address, code: ANY_CODE } : null);
        const blocker = open && post.publishState === "scheduled" ? (!live ? "plan_required" : post.publishRetryAt === null && isTooLate(post.scheduledAt, now) ? "missed" : blockerFor({ channel: post.channel, text, picture: (post.fileId && picture.get(post.fileId)) || null, video: (post.videoFileId && video.get(post.videoFileId)) || null }, this.factsOf(accounts.find((account) => account.channel === post.channel)))) : null;
        return [post.id, { state: post.publishState, reason: post.publishState === "scheduled" ? blocker : asReason(post.publishReason), publishedAt: post.publishedAt, url: post.publishUrl, storeLink }];
      }),
    );
  }

  /** For staff: posts by state, failures by reason, what is stuck, accounts by channel, and the posts that need someone. Never a post's text. */
  async numbers(): Promise<SocialNumbersDto> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - PUBLISHING_STUCK_MINUTES * MINUTE_MS);
    const stuckWhere = { publishState: "publishing", publishStartedAt: { lt: since } } as const;
    const [states, reasons, stuck, byChannel, rows] = await Promise.all([
      this.prisma.post.groupBy({ by: ["publishState"], _count: { _all: true } }),
      this.prisma.post.groupBy({ by: ["publishReason"], where: { publishState: { in: ["failed", "missed"] }, publishReason: { not: null } }, _count: { _all: true } }),
      this.prisma.post.count({ where: stuckWhere }),
      this.accounts.numbers(SOCIAL_CHANNELS),
      this.prisma.post.findMany({
        where: { OR: [{ publishState: { in: ["failed", "missed"] } }, stuckWhere] },
        orderBy: { updatedAt: "desc" },
        take: ATTENTION,
        select: { id: true, workspaceId: true, channel: true, publishState: true, publishReason: true, scheduledAt: true, updatedAt: true, workspace: { select: { name: true, accountId: true } } },
      }),
    ]);
    const count = new Map(states.map((row) => [row.publishState, row._count._all]));
    return {
      providerConfigured: this.provider !== null,
      byState: PUBLISH_STATES.map((state) => ({ state, posts: count.get(state) ?? 0 })),
      byReason: reasons.flatMap((row) => (asReason(row.publishReason) ? [{ reason: asReason(row.publishReason)!, posts: row._count._all }] : [])).sort((a, b) => b.posts - a.posts),
      stuck,
      stuckMinutes: PUBLISHING_STUCK_MINUTES,
      byChannel,
      attention: rows.map(({ workspace, publishState, publishReason, ...row }) => ({ ...row, state: publishState, reason: asReason(publishReason), stuck: publishState === "publishing", workspaceName: workspace.name, accountId: workspace.accountId })),
    };
  }

  /** Puts a failed or missed post back and sends it at once: a new send, so a new key. */
  private async again(where: { id: string; workspaceId?: string }, actor: AuditActor, action: typeof AuditAction.postSentAgain | typeof AuditAction.postRetried): Promise<void> {
    await this.accounts.open();
    const post = await this.prisma.post.findFirst({ where, select: { id: true, workspaceId: true, channel: true, publishState: true, publishReason: true } });
    if (!post) throw notFound();
    // Staff too: nothing is published from a locked workspace.
    await assertWorkspaceInUse(this.prisma, post.workspaceId);
    const now = this.clock.now();
    const taken = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.post.updateMany({
        where: { id: post.id, publishState: { in: ["failed", "missed"] } },
        data: { publishState: "scheduled", publishReason: null, publishRound: { increment: 1 }, publishAttempts: 0, providerPostRef: null, publishRetryAt: now, updatedAt: now },
      });
      if (count === 0) return false;
      await this.audit.record({ actor, action, target: { type: AuditTarget.post, id: post.id }, before: { state: post.publishState, reason: post.publishReason }, after: { state: "scheduled", workspaceId: post.workspaceId, channel: post.channel } }, tx);
      return true;
    });
    if (!taken) throw notSendable();
    this.logger.info({ event: SocialEvent.postSentAgain, workspaceId: post.workspaceId, postId: post.id, by: actor.type, from: post.publishState }, "Post sent again");
    await this.sendSafely(post.id);
  }

  /** One post's send, with nothing thrown: what goes wrong is on the post, or it is tried again. Answers whether this call took it. */
  private async sendSafely(postId: string): Promise<boolean> {
    try {
      return await this.send(postId);
    } catch (error) {
      this.logger.error({ event: SocialEvent.sendFailed, postId, err: error }, "Sending a post failed unexpectedly");
      return false;
    }
  }

  private async send(postId: string): Promise<boolean> {
    const provider = this.provider;
    if (!provider) return false;
    const startedAt = this.clock.now();
    // One sender per post: only the update that finds it scheduled goes on.
    const taken = await this.prisma.post.updateMany({ where: { ...IN_USE_WORKSPACE, id: postId, publishState: "scheduled" }, data: { publishState: "publishing", publishStartedAt: startedAt, publishAttempts: { increment: 1 }, publishReason: null, updatedAt: startedAt } });
    if (taken.count === 0) return false;
    const post = await this.prisma.post.findUniqueOrThrow({ where: { id: postId }, select: sendSelect });
    // The plan ended, or never included marketing: the post does not go out (billing/free-account.md).
    if (!(await this.entitlements.marketingFor(post.workspaceId))) {
      await this.fail(post, "plan_required");
      return true;
    }
    const account = post.channel ? await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId: post.workspaceId, channel: post.channel } }, select: accountSelect }) : null;
    const link = post.channel && takesStoreLink(post.channel) ? await this.links.forPost({ id: post.id, workspaceId: post.workspaceId, campaignId: post.campaignId, channel: post.channel }) : null;
    const text = postText(post, link);
    const facts = post.file?.status === "ready" ? { width: post.file.width, height: post.file.height } : null;
    // A video whose file is no longer one a post sends: the post goes out with its picture, as it would with no video.
    let videoFacts = videoFactsOf(post.videoFile);
    if (post.videoFileId && !videoFacts) this.videoGone(post);
    const blocked = (video: VideoFacts | null) => blockerFor({ channel: post.channel, text, picture: facts, video }, this.factsOf(account ?? undefined));
    const blocker = blocked(videoFacts);
    if (blocker || !post.channel || !account) {
      await this.fail(post, blocker ?? "no_account");
      return true;
    }

    let video: Awaited<ReturnType<PostPublisher["videoFor"]>> = null;
    try {
      video = videoFacts && post.videoFileId ? await this.videoFor(post.workspaceId, post.videoFileId, videoFacts, post.videoFile!.kind) : null;
      if (videoFacts && !video) {
        // Its row is there and its bytes are not: the same fall back, checked as the picture post it now is.
        this.videoGone(post);
        videoFacts = null;
        const withoutVideo = blocked(null);
        if (withoutVideo) {
          await this.fail(post, withoutVideo);
          return true;
        }
      }
      // With a video the picture is only its cover: read where the channel shows one, and left out when it cannot be made to fit.
      const wanted = facts && post.fileId && (!video || SOCIAL_COVER_CHANNELS.includes(post.channel));
      const picture = wanted ? await this.pictureFor(post.workspaceId, post.fileId!, post.channel, madeByModel(post.file!.kind)) : null;
      if (!video && (picture === "unfit" || (!picture && CHANNEL_RULES[post.channel].pictureRequired))) {
        await this.fail(post, picture === "unfit" ? "picture_shape" : "picture_needed");
        return true;
      }
      const answer = await provider.publish({
        accountRef: account.accountRef,
        channel: post.channel,
        text,
        picture: picture === "unfit" ? null : picture,
        video: video?.video ?? null,
        // The same for every try of this send: the provider answers a repeat with the first post.
        idempotencyKey: `${post.id}:${String(post.publishRound)}`,
        reference: post.id,
        ...(post.channel === "tiktok" && account.tiktokAudience ? { tiktok: { audience: account.tiktokAudience, allowComments: account.tiktokAllowComments ?? false } } : {}),
      });
      await this.settle(post.id, answer);
    } catch (error) {
      if (error instanceof ProviderRejected) await this.refused(post, error, account, provider);
      else await this.later(post, error);
    } finally {
      video?.close();
    }
    return true;
  }

  private videoGone(post: SendRow): void {
    this.logger.warn({ event: SocialEvent.postVideoGone, workspaceId: post.workspaceId, postId: post.id, channel: post.channel, fileId: post.videoFileId }, "A post's video is gone: its picture goes out instead");
  }

  /**
   * The post's video as the provider takes it: a stream of its bytes from our storage, opened here
   * once to know it is there (and how large it really is), and again for each further try of an
   * upload. Never read into memory. Null: its bytes are gone. Storage that cannot be reached
   * throws, and the send is tried again. `close` lets go of a stream nobody read.
   */
  private async videoFor(workspaceId: string, fileId: string, facts: VideoFacts, kind: string): Promise<{ video: SocialVideo; close: () => void } | null> {
    let first: Readable | null;
    let sizeBytes: number;
    try {
      const opened = await this.files.open(workspaceId, fileId);
      first = opened.stream;
      sizeBytes = opened.sizeBytes;
    } catch (error) {
      if (error instanceof AppException && error.errorCode === ErrorCode.not_found) return null;
      throw error;
    }
    const open = async (): Promise<Readable> => {
      const stream = first ?? (await this.files.open(workspaceId, fileId)).stream;
      first = null;
      return stream;
    };
    return { video: { open, sizeBytes, mimeType: VIDEO_TYPE, durationMs: facts.durationMs, width: facts.width, height: facts.height, generated: madeByModel(kind) }, close: () => first?.destroy() };
  }

  /** The provider refused the call: trying the same again would not help. */
  private async refused(post: SendRow, error: ProviderRejected, account: AccountRow, provider: SocialProvider): Promise<void> {
    if (error.errorCode === SocialErrorCode.reconnectNeeded) {
      await this.accounts.lostSignIn(account.accountRef);
      return this.fail(post, "reconnect_needed");
    }
    if (error.errorCode === SocialErrorCode.duplicate) return this.fail(post, "duplicate");
    // The video is what was refused: the person can send the picture in its place.
    if (error.errorCode === SocialErrorCode.videoRefused) return this.fail(post, "video_not_taken");
    // Our key or our plan at the provider: ours to fix, not the person's.
    if (error.errorCode === SocialErrorCode.planRefused || error.errorCode === ProviderErrorCode.authFailed) return this.fail(post, "service_down", provider.name);
    return this.fail(post, "channel_refused");
  }

  /** The provider (or our storage) could not be reached: tried again later, with the same key, up to SEND_ATTEMPTS times. */
  private async later(post: SendRow, error: unknown): Promise<void> {
    const tries = post.publishAttempts;
    const wait = RETRY_AFTER_MINUTES[tries - 1];
    if (tries >= SEND_ATTEMPTS || wait === undefined) return this.fail(post, "service_down");
    const now = this.clock.now();
    await this.prisma.post.updateMany({ where: { id: post.id, publishState: "publishing" }, data: { publishState: "scheduled", publishRetryAt: new Date(now.getTime() + wait * MINUTE_MS), updatedAt: now } });
    this.logger.warn({ event: SocialEvent.postRetryLater, workspaceId: post.workspaceId, postId: post.id, channel: post.channel, attempt: tries, errorCode: error instanceof Error && "errorCode" in error ? error.errorCode : "unexpected" }, "Post will be tried again");
  }

  /** What the channel answered, kept on the post. Only a post still publishing takes an answer, so an answer heard twice changes nothing. */
  private async settle(postId: string, answer: SocialPost): Promise<void> {
    const now = this.clock.now();
    const publishing = { id: postId, publishState: "publishing" } as const;
    if (answer.state === "published") {
      const { count } = await this.prisma.post.updateMany({ where: publishing, data: { publishState: "published", publishReason: null, publishedAt: now, publishUrl: answer.url, providerPostRef: answer.ref, publishRetryAt: null, updatedAt: now } });
      if (count > 0) this.logger.info({ event: SocialEvent.postPublished, postId }, "Post published");
    } else if (answer.state === "publishing") {
      const { count } = await this.prisma.post.updateMany({ where: { ...publishing, providerPostRef: null }, data: { providerPostRef: answer.ref, updatedAt: now } });
      if (count > 0) this.logger.info({ event: SocialEvent.postPublishing, postId }, "Post taken by the provider, still publishing");
    } else {
      const reason = reasonForFailure(answer.failure);
      const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { id: true, workspaceId: true, channel: true } });
      if (!post) return;
      if (reason === "reconnect_needed" && post.channel) {
        const account = await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId: post.workspaceId, channel: post.channel } }, select: { accountRef: true } });
        if (account) await this.accounts.lostSignIn(account.accountRef);
      }
      await this.fail(post, reason, undefined, answer.ref);
    }
  }

  private async fail(post: { id: string; workspaceId: string; channel: SocialChannel | null }, reason: PublishReason, provider?: string, ref?: string): Promise<void> {
    const now = this.clock.now();
    const { count } = await this.prisma.post.updateMany({ where: { id: post.id, publishState: "publishing" }, data: { publishState: "failed", publishReason: reason, publishRetryAt: null, updatedAt: now, ...(ref ? { providerPostRef: ref } : {}) } });
    if (count > 0) this.logger.warn({ event: SocialEvent.postFailed, workspaceId: post.workspaceId, postId: post.id, channel: post.channel, reason, ...(provider ? { provider } : {}) }, "Post not published");
  }

  /**
   * The picture as the channel takes it: as it is stored when its type and size fit; otherwise a
   * JPEG, at the best quality that fits. Null: its file is gone. `unfit`: no quality fits.
   */
  private async pictureFor(workspaceId: string, fileId: string, channel: SocialChannel, generated: boolean): Promise<SocialPicture | null | "unfit"> {
    const stored = await this.files.pictureBytes(workspaceId, fileId);
    if (!stored) return null;
    const max = CHANNEL_RULES[channel].pictureMaxBytes;
    if ((stored.mimeType === "image/png" || stored.mimeType === "image/jpeg") && stored.bytes.length <= max) return { bytes: stored.bytes, mimeType: stored.mimeType, generated };
    for (const quality of JPEG_QUALITIES) {
      const bytes = await asJpeg(stored.bytes, quality);
      if (bytes.length <= max) return { bytes, mimeType: "image/jpeg", generated };
    }
    return "unfit";
  }

  /** An account as the rules see it. One connected through another provider than the one in use cannot post. */
  private factsOf(account: AccountRow | undefined): AccountFacts | null {
    if (!account) return null;
    return { state: this.provider && account.provider !== this.provider.name ? "reconnect_needed" : account.state, tiktokAudience: account.tiktokAudience };
  }
}
