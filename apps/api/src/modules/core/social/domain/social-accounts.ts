import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AppConfig } from "@/config/app-config";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError, ProviderRejected } from "@/infra/providers/provider-error";
import { SOCIAL_PROVIDER, type SocialChannel, type SocialConnection, SocialErrorCode, type SocialProvider, type SocialSlot } from "@/infra/providers/social/social.port";
import { REDIS } from "@/infra/redis/redis.module";
import { Files } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import type { ChannelAccountsDto, SocialAccountDto, SocialConnectionDto, TiktokOptionsDto } from "./social.dto";
import { SocialEvent } from "./social.events";

const closed = () => new AppException(ErrorCode.social_closed, HttpStatus.FORBIDDEN, "Social publishing is off (flag social_publishing, or no provider configured)");
const unavailable = () => new AppException(ErrorCode.social_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The social provider did not answer");
const noAccount = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No account connected on this channel");
const noConnection = () => new AppException(ErrorCode.social_no_connection, HttpStatus.CONFLICT, "No connection is waiting for a choice on this channel");
const badAudience = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "audience", rule: "isIn" }]);

/** How long a started connection is remembered: the person signs in on the channel's site meanwhile. */
const CONNECT_TTL_SECONDS = 60 * 60;
const pendingKey = (workspaceId: string, channel: SocialChannel) => `social:connect:${workspaceId}:${channel}`;

const accountSelect = { id: true, channel: true, provider: true, accountRef: true, handle: true, name: true, state: true, tiktokAudience: true, tiktokAllowComments: true, connectedAt: true } as const;
type AccountRow = Prisma.SocialAccountGetPayload<{ select: typeof accountSelect }>;

/**
 * A workspace's connected social accounts (docs/features/social-publishing.md): one per channel.
 * Connecting sends the person to the channel's own sign-in through the provider; the connection
 * started is remembered in Redis by workspace and channel, so its id never travels through the
 * browser and a process holds none of it. Handles and names are never logged or audited.
 * An account that is disconnected or replaced takes its analytics with it
 * (docs/features/social-analytics.md, Data): they were read under its sign-in.
 */
@Injectable()
export class SocialAccounts {
  constructor(
    private readonly entitlements: Entitlements,
    private readonly prisma: PrismaService,
    @Inject(SOCIAL_PROVIDER) private readonly provider: SocialSlot,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly flags: FeatureFlags,
    private readonly files: Files,
    private readonly audit: AuditLog,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SocialAccounts.name);
  }

  /** Publishing is on: the flag, and a provider to publish through. */
  async isOpen(): Promise<boolean> {
    return this.provider !== null && (await this.flags.isEnabled("social_publishing"));
  }

  /** The kill switch: off, connecting and sending answer `social_closed`. Connected accounts stay. */
  async open(): Promise<SocialProvider> {
    if (!this.provider || !(await this.flags.isEnabled("social_publishing"))) throw closed();
    return this.provider;
  }

  async list(workspaceId: string): Promise<SocialAccountDto[]> {
    const rows = await this.prisma.socialAccount.findMany({ where: { workspaceId }, orderBy: { connectedAt: "asc" }, select: accountSelect });
    return rows.map((row) => this.toDto(row));
  }

  /** Starts connecting the channel's account: answers the channel's sign-in address. Connecting again replaces the account. */
  async connect(workspaceId: string, channel: SocialChannel, userId: string): Promise<{ signInUrl: string }> {
    await this.entitlements.requireMarketingFor(workspaceId);
    const provider = await this.open();
    const returnUrl = `${this.config.get("DASHBOARD_URL")}/w/${workspaceId}/channels?connecting=${channel}`;
    const connection = await this.ask(async () => {
      // The workspace's id and nothing else names it at the provider.
      const { groupRef } = await provider.group(workspaceId);
      return provider.connect({ groupRef, channel, returnUrl });
    });
    if (!connection.signInUrl) throw unavailable();
    await this.redis.set(pendingKey(workspaceId, channel), connection.ref, "EX", CONNECT_TTL_SECONDS);
    this.logger.info({ event: SocialEvent.connectStarted, workspaceId, channel, userId, provider: provider.name }, "Social connection started");
    return { signInUrl: connection.signInUrl };
  }

  /** Where the connection the workspace started on this channel stands. Once the channel says it is connected, the account is kept. */
  async connection(workspaceId: string, channel: SocialChannel, userId: string): Promise<SocialConnectionDto> {
    const provider = await this.open();
    const ref = await this.redis.get(pendingKey(workspaceId, channel));
    if (!ref) return { state: "none", options: [], account: null };
    let connection: SocialConnection;
    try {
      connection = await provider.connection(ref);
    } catch (error) {
      if (!(error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notFound)) throw this.failure(error);
      await this.redis.del(pendingKey(workspaceId, channel));
      return { state: "expired", options: [], account: null };
    }
    return this.settle(provider, workspaceId, channel, userId, connection);
  }

  /** Ends a connection waiting for a choice (a Facebook Page, a LinkedIn profile or company page). */
  async choose(workspaceId: string, channel: SocialChannel, optionId: string, userId: string): Promise<SocialConnectionDto> {
    const provider = await this.open();
    const ref = await this.redis.get(pendingKey(workspaceId, channel));
    if (!ref) throw noConnection();
    return this.settle(provider, workspaceId, channel, userId, await this.ask(() => provider.choose(ref, optionId)));
  }

  /** Removes the account here and at the provider. Works while publishing is off: leaving is never closed. */
  async disconnect(workspaceId: string, channel: SocialChannel, userId: string): Promise<void> {
    const row = await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId, channel } }, select: accountSelect });
    if (!row) throw noAccount();
    // The provider's copy goes first: were it left behind, nobody could remove it later.
    if (this.provider && this.provider.name === row.provider) await this.ask(() => this.provider!.disconnect(row.accountRef));
    await this.prisma.$transaction(async (tx) => {
      // Its posts, days and audience go with its row; the pictures copied from the channel are files, removed here.
      await this.forgetPictures(tx, workspaceId, row.id);
      await tx.socialAccount.deleteMany({ where: { id: row.id } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.socialAccountDisconnected, target: { type: AuditTarget.socialAccount, id: row.id }, before: { workspaceId, channel, state: row.state } }, tx);
    });
    await this.redis.del(pendingKey(workspaceId, channel));
    this.logger.info({ event: SocialEvent.accountDisconnected, workspaceId, channel, userId }, "Social account disconnected");
  }

  /** TikTok: who may see a post, as the connected account allows it. */
  async tiktokOptions(workspaceId: string): Promise<TiktokOptionsDto> {
    const provider = await this.open();
    const row = await this.own(workspaceId, "tiktok", provider);
    return this.ask(() => provider.accountOptions(row.accountRef, "tiktok"));
  }

  /** TikTok: the person's choices, made once and sent with every post. */
  async setTiktokChoices(workspaceId: string, choices: { audience: string; allowComments: boolean }, userId: string): Promise<SocialAccountDto> {
    const provider = await this.open();
    const row = await this.own(workspaceId, "tiktok", provider);
    const { audiences } = await this.ask(() => provider.accountOptions(row.accountRef, "tiktok"));
    if (!audiences.includes(choices.audience)) throw badAudience();
    const saved = await this.prisma.$transaction(async (tx) => {
      const next = await tx.socialAccount.update({ where: { id: row.id }, data: { tiktokAudience: choices.audience, tiktokAllowComments: choices.allowComments, updatedAt: this.clock.now() }, select: accountSelect });
      // The audience is the channel's own enum value, not something a person wrote.
      await this.audit.record({ actor: userActor(userId), action: AuditAction.socialAccountChoicesSet, target: { type: AuditTarget.socialAccount, id: row.id }, after: { workspaceId, channel: "tiktok", audience: choices.audience, allowComments: choices.allowComments } }, tx);
      return next;
    });
    this.logger.info({ event: SocialEvent.choicesSet, workspaceId, channel: "tiktok", userId }, "TikTok choices set");
    return this.toDto(saved);
  }

  /** The channel no longer accepts an account's sign-in (the provider said so): it must be connected again. Answers how many rows changed. */
  async lostSignIn(accountRef: string): Promise<number> {
    if (!this.provider) return 0;
    const { count } = await this.prisma.socialAccount.updateMany({ where: { provider: this.provider.name, accountRef, state: "connected" }, data: { state: "reconnect_needed", updatedAt: this.clock.now() } });
    if (count > 0) this.logger.warn({ event: SocialEvent.accountLostSignIn, provider: this.provider.name, accounts: count }, "Social account must be connected again");
    return count;
  }

  /** For staff: connected accounts by channel. Counts only. */
  async numbers(channels: readonly SocialChannel[]): Promise<ChannelAccountsDto[]> {
    const rows = await this.prisma.socialAccount.groupBy({ by: ["channel", "state"], _count: { _all: true } });
    const count = (channel: SocialChannel, state?: string) => rows.filter((row) => row.channel === channel && (!state || row.state === state)).reduce((sum, row) => sum + row._count._all, 0);
    return channels.map((channel) => ({ channel, accounts: count(channel), reconnectNeeded: count(channel, "reconnect_needed") }));
  }

  /** What a connection became: the account is kept once it is connected, and the pending connection forgotten once it ended. */
  private async settle(provider: SocialProvider, workspaceId: string, channel: SocialChannel, userId: string, connection: SocialConnection): Promise<SocialConnectionDto> {
    if (connection.state === "connected" && connection.accountRef) {
      const account = await this.keep(provider, workspaceId, channel, userId, connection.accountRef);
      await this.redis.del(pendingKey(workspaceId, channel));
      return { state: "connected", options: [], account };
    }
    if (connection.state === "failed" || connection.state === "expired" || connection.state === "connected") {
      await this.redis.del(pendingKey(workspaceId, channel));
      return { state: connection.state === "connected" ? "failed" : connection.state, options: [], account: null };
    }
    return { state: connection.state, options: connection.options, account: null };
  }

  private async keep(provider: SocialProvider, workspaceId: string, channel: SocialChannel, userId: string, accountRef: string): Promise<SocialAccountDto> {
    const found = await this.ask(() => provider.account(accountRef));
    const now = this.clock.now();
    const before = await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId, channel } }, select: accountSelect });
    const same = before?.provider === provider.name && before.accountRef === accountRef;
    const data = { provider: provider.name, accountRef, handle: found.handle, name: found.name, state: found.state, connectedById: userId, updatedAt: now };
    const saved = await this.prisma.$transaction(async (tx) => {
      // Another account: what was read of the one before goes, and this one's past is brought in from the start.
      if (before && !same) {
        await this.forgetPictures(tx, workspaceId, before.id);
        await tx.channelPost.deleteMany({ where: { accountId: before.id } });
        await tx.channelDay.deleteMany({ where: { accountId: before.id } });
        await tx.channelReading.deleteMany({ where: { accountId: before.id } });
        await tx.channelAudience.deleteMany({ where: { accountId: before.id } });
      }
      const fresh = { historyState: "waiting", historyAttempts: 0, historyRetryAt: null, historyStartedAt: null, historyEndedAt: null, historyImportRef: null, numbersReadAt: null, numbersDueAt: null, numbersFailures: 0, audienceReadAt: null, audienceState: null, audienceDueAt: null } as const;
      const row = await tx.socialAccount.upsert({
        where: { workspaceId_channel: { workspaceId, channel } },
        create: { workspaceId, channel, connectedAt: now, ...data },
        // Another account: TikTok's choices were made for the one before.
        update: same ? data : { ...data, ...fresh, connectedAt: now, tiktokAudience: null, tiktokAllowComments: null },
        select: accountSelect,
      });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.socialAccountConnected, target: { type: AuditTarget.socialAccount, id: row.id }, after: { workspaceId, channel, provider: provider.name, replaced: before !== null && !same } }, tx);
      return row;
    });
    // The account it replaced is ours to remove at the provider; if that fails it is only left unused there.
    if (before && !same && before.provider === provider.name) await provider.disconnect(before.accountRef).catch(() => undefined);
    this.logger.info({ event: SocialEvent.accountConnected, workspaceId, channel, userId, provider: provider.name, state: found.state }, "Social account connected");
    return this.toDto(saved);
  }

  /** Removes the pictures copied from an account's channel. Its other analytics rows are the caller's to remove. */
  private async forgetPictures(tx: Prisma.TransactionClient, workspaceId: string, accountId: string): Promise<void> {
    const posts = await tx.channelPost.findMany({ where: { accountId, fileId: { not: null } }, select: { fileId: true } });
    await this.files.removeChannelPictures(tx, workspaceId, posts.map((post) => post.fileId!));
  }

  /** The workspace's account on the channel, connected through the provider in use. */
  private async own(workspaceId: string, channel: SocialChannel, provider: SocialProvider): Promise<AccountRow> {
    const row = await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId, channel } }, select: accountSelect });
    if (!row || row.provider !== provider.name) throw noAccount();
    return row;
  }

  /** An account connected through another provider than the one in use cannot post: it reads as needing a reconnect. */
  private toDto(row: AccountRow): SocialAccountDto {
    const usable = this.provider === null || row.provider === this.provider.name;
    return {
      channel: row.channel,
      state: usable ? row.state : "reconnect_needed",
      handle: row.handle,
      name: row.name,
      tiktok: row.channel === "tiktok" && row.tiktokAudience ? { audience: row.tiktokAudience, allowComments: row.tiktokAllowComments ?? false } : null,
      connectedAt: row.connectedAt,
    };
  }

  private async ask<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      throw this.failure(error);
    }
  }

  /** A provider's failure as the API answers it: the person can only try again. The provider's own code stays in the logs (callProvider). */
  private failure(error: unknown): unknown {
    if (error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notFound) return noConnection();
    return error instanceof ProviderError ? unavailable() : error;
  }
}
