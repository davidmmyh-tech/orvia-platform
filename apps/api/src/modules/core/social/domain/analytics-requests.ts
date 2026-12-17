import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException, RetryLaterException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditTarget } from "@/infra/audit/audit-actions";
import { type AuditActor, AuditLog, staffActor, userActor } from "@/infra/audit/audit-log";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { SocialChannel } from "@/infra/providers/social/social.port";
import { REDIS } from "@/infra/redis/redis.module";
import { AnalyticsEvent } from "./analytics.events";
import { MINUTE_MS } from "./analytics-rules";
import { SocialAccounts } from "./social-accounts";

/** A workspace's channels are read at a person's asking this often at most: the provider's own numbers move slower than that. */
export const REFRESH_EVERY_MINUTES = 15;

const refreshKey = (workspaceId: string) => `analytics:refresh:${workspaceId}`;

/**
 * What a person may ask of the analytics sweep (docs/features/social-analytics.md, Actions): read
 * the channels now, and bring a failed history in again. Each only marks the account; the
 * worker's sweep does the work. The wait between two refreshes is held in Redis, so every copy
 * of the API sees it.
 */
@Injectable()
export class AnalyticsRequests {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly accounts: SocialAccounts,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AnalyticsRequests.name);
  }

  /** When a refresh may next be asked for. Null: now. */
  async refreshAt(workspaceId: string): Promise<Date | null> {
    const left = await this.redis.pttl(refreshKey(workspaceId));
    return left > 0 ? new Date(this.clock.now().getTime() + left) : null;
  }

  /** The next sweep reads the workspace's connected channels. Answers when it may be asked again. */
  async refresh(workspaceId: string, userId: string): Promise<Date> {
    await this.accounts.open();
    const wait = REFRESH_EVERY_MINUTES * MINUTE_MS;
    if ((await this.redis.set(refreshKey(workspaceId), "1", "PX", wait, "NX")) !== "OK") {
      const left = Math.max(1, Math.ceil((await this.redis.pttl(refreshKey(workspaceId))) / 1000));
      throw new RetryLaterException(ErrorCode.analytics_refreshed_recently, left, "The channels were read at a person's asking a moment ago");
    }
    const now = this.clock.now();
    const marked = await this.prisma.socialAccount.updateMany({ where: { workspaceId, state: "connected" }, data: { numbersDueAt: now } });
    await this.audit.record({ actor: userActor(userId), action: AuditAction.analyticsRefreshed, target: { type: AuditTarget.workspace, id: workspaceId }, after: { channels: marked.count } });
    this.logger.info({ event: AnalyticsEvent.refreshAsked, workspaceId, userId, channels: marked.count }, "Analytics refresh asked");
    return new Date(now.getTime() + wait);
  }

  /** A channel's failed history is brought in again, from the first try. One that did not fail is left as it is. */
  async importAgain(workspaceId: string, channel: SocialChannel, userId: string): Promise<void> {
    await this.accounts.open();
    await this.again({ workspaceId_channel: { workspaceId, channel } }, userActor(userId), AuditAction.analyticsImportRequested);
  }

  /** Staff bring a failed history in again, by the channel account's id. */
  async retryImport(socialAccountId: string, staffId: string): Promise<void> {
    await this.accounts.open();
    await this.again({ id: socialAccountId }, staffActor(staffId), AuditAction.analyticsImportRetried);
  }

  /** Puts a failed history back to its first try, and records who asked. The mark and its record are written together. */
  private async again(where: { id: string } | { workspaceId_channel: { workspaceId: string; channel: SocialChannel } }, actor: AuditActor, action: typeof AuditAction.analyticsImportRequested | typeof AuditAction.analyticsImportRetried): Promise<void> {
    const account = await this.prisma.socialAccount.findUnique({ where, select: { id: true, workspaceId: true, channel: true } });
    if (!account) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "The channel has no account");
    const changed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.socialAccount.updateMany({ where: { id: account.id, historyState: "failed" }, data: { historyState: "waiting", historyAttempts: 0, historyRetryAt: null, historyStartedAt: null, historyEndedAt: null, historyImportRef: null } });
      if (count === 0) return false;
      await this.audit.record({ actor, action, target: { type: AuditTarget.socialAccount, id: account.id }, before: { historyState: "failed" }, after: { historyState: "waiting", workspaceId: account.workspaceId, channel: account.channel } }, tx);
      return true;
    });
    if (!changed) return;
    this.logger.info({ event: AnalyticsEvent.importAsked, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, by: actor.type }, "Channel history asked for again");
  }
}
