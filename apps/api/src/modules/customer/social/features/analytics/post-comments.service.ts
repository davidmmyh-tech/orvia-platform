import { createHash } from "node:crypto";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Cache } from "cache-manager";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError, ProviderRejected } from "@/infra/providers/provider-error";
import { type SocialComment, SocialErrorCode } from "@/infra/providers/social/social.port";
import { AnalyticsEvent, SocialAccounts } from "@/modules/core/social/social.module";
import type { AnalyticsCommentsDto, AnalyticsReplyDto } from "./analytics.dto";

/** An answer is held this long, as the provider holds its own: opening a post twice reads the channel once. */
const HELD_MS = 10 * 60_000;

const replyOf = (comment: SocialComment): AnalyticsReplyDto => ({ id: comment.id, author: comment.author, fromOwner: comment.fromOwner, text: comment.text, at: comment.at, likes: comment.likes });

const NOT_GIVEN: AnalyticsCommentsDto = { state: "not_given", items: [], nextCursor: null };

/**
 * A post's comments, read from the channel when they are asked for
 * (docs/features/social-analytics.md, Comments). No copy is kept: an answer is only held for ten
 * minutes in the cache, which may lose it. A commenter's name and words are never logged.
 */
@Injectable()
export class PostCommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: SocialAccounts,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PostCommentsService.name);
  }

  async of(workspaceId: string, channelPostId: string, cursor: string | null): Promise<AnalyticsCommentsDto> {
    const provider = await this.accounts.open();
    const post = await this.prisma.channelPost.findFirst({ where: { id: channelPostId, workspaceId }, select: { id: true, channel: true, channelPostId: true, account: { select: { accountRef: true, provider: true, state: true } } } });
    if (!post) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such post");
    // Nothing to ask by, or nobody to ask as.
    if (!post.channelPostId || post.account.provider !== provider.name || post.account.state !== "connected") return NOT_GIVEN;

    // The cursor is the provider's and the client's to hold: only its digest goes in a key.
    const key = `analytics:comments:${post.id}:${cursor ? createHash("sha256").update(cursor).digest("hex").slice(0, 32) : "first"}`;
    const held = await this.cache.get<AnalyticsCommentsDto>(key);
    if (held) return held;

    let answer: AnalyticsCommentsDto;
    try {
      const page = await provider.comments({ accountRef: post.account.accountRef, channelPostId: post.channelPostId, cursor });
      answer = { state: "given", items: page.comments.map((comment) => ({ ...replyOf(comment), replyCount: comment.replyCount, replies: comment.replies.map(replyOf) })), nextCursor: page.nextCursor };
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      if (!(error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notGiven)) {
        this.logger.warn({ event: AnalyticsEvent.commentsFailed, workspaceId, channel: post.channel, errorCode: error.errorCode }, "Comments not read");
        throw new AppException(ErrorCode.comments_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The comments could not be read");
      }
      answer = NOT_GIVEN;
    }
    await this.cache.set(key, answer, HELD_MS);
    return answer;
  }
}
