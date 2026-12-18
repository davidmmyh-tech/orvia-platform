import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ProviderError, ProviderRejected } from "@/infra/providers/provider-error";
import { SOCIAL_PROVIDER, SocialErrorCode, type SocialProvider, type SocialSlot } from "@/infra/providers/social/social.port";
import { AnalyticsEvent } from "./analytics.events";
import { AUDIENCE_RETRY_DAYS, DAY_MS, HISTORY_ATTEMPTS, HISTORY_RETRY_MINUTES, HISTORY_STUCK_MINUTES, MINUTE_MS, READ_RETRY_MINUTES } from "./analytics-rules";
import { ChannelAudienceReader } from "./channel-audience";
import { ChannelNumbers, type SyncAccount, syncSelect } from "./channel-numbers";
import { SocialAccounts } from "./social-accounts";
import { IN_USE_WORKSPACE } from "@/modules/core/accounts/accounts.module";

/** The most accounts one sweep takes of each kind of work: the rest wait a minute. */
const SWEEP_HISTORIES = 5;
const SWEEP_READS = 10;
const SWEEP_AUDIENCES = 5;

const errorCodeOf = (error: unknown): string => (error instanceof ProviderError ? error.errorCode : "unexpected");

/**
 * Keeps every connected channel's analytics (docs/features/social-analytics.md, Main flow and
 * States). The worker's sweep finds what is due in Postgres: histories to bring in, channels to
 * read, audiences to read. One account's failure is kept on that account and never stops the
 * others. Nothing runs while publishing is off (the flag is shared), or for an account connected
 * through another provider than the one in use.
 */
@Injectable()
export class SocialAnalytics {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SOCIAL_PROVIDER) private readonly provider: SocialSlot,
    private readonly accounts: SocialAccounts,
    private readonly numbers: ChannelNumbers,
    private readonly audience: ChannelAudienceReader,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SocialAnalytics.name);
  }

  /** Every minute, in the worker. */
  async sweep(): Promise<{ histories: number; reads: number; audiences: number }> {
    const provider = this.provider;
    if (!provider || !(await this.accounts.isOpen())) return { histories: 0, reads: 0, audiences: 0 };
    const now = this.clock.now();
    // A locked workspace's channels are not read (renewing-lines.md); reading picks up where it stopped once it is unlocked.
    const usable = { ...IN_USE_WORKSPACE, provider: provider.name, state: "connected" } as const;
    const due = (field: "historyRetryAt" | "numbersDueAt" | "audienceDueAt") => ({ OR: [{ [field]: null }, { [field]: { lte: now } }] });

    const histories = await this.prisma.socialAccount.findMany({ where: { ...usable, historyState: { in: ["waiting", "importing"] }, ...due("historyRetryAt") }, orderBy: { connectedAt: "asc" }, take: SWEEP_HISTORIES, select: syncSelect });
    for (const account of histories) await this.history(provider, account);

    // A history reads the channel itself when it ends: until then the channel is not read beside it.
    const reads = await this.prisma.socialAccount.findMany({ where: { ...usable, historyState: { in: ["ready", "failed"] }, ...due("numbersDueAt") }, orderBy: { numbersDueAt: { sort: "asc", nulls: "first" } }, take: SWEEP_READS, select: syncSelect });
    for (const account of reads) await this.readSafely(provider, account);

    const audiences = await this.prisma.socialAccount.findMany({ where: { ...usable, ...due("audienceDueAt") }, orderBy: { audienceDueAt: { sort: "asc", nulls: "first" } }, take: SWEEP_AUDIENCES, select: syncSelect });
    for (const account of audiences) await this.audienceSafely(provider, account);

    const counts = { histories: histories.length, reads: reads.length, audiences: audiences.length };
    if (counts.histories + counts.reads + counts.audiences > 0) this.logger.info({ event: AnalyticsEvent.sweepDone, ...counts }, "Analytics sweep done");
    return counts;
  }

  /** The provider said an account's numbers were read again: the next sweep reads them. Safe to hear twice. */
  async changed(accountRef: string): Promise<void> {
    if (!this.provider) return;
    await this.prisma.socialAccount.updateMany({ where: { provider: this.provider.name, accountRef }, data: { numbersDueAt: this.clock.now() } });
  }

  /**
   * One step of bringing a channel's past in: ask the provider to fetch its past posts, wait for
   * that, then read everything. A channel that gives no list of past posts is read as it is.
   */
  private async history(provider: SocialProvider, account: SyncAccount): Promise<void> {
    const now = this.clock.now();
    try {
      if (account.historyState === "waiting") {
        const importRef = await provider.importPosts(account.accountRef, `${account.id}:${String(account.historyAttempts)}:${String(now.getTime())}`).then(
          (started) => started.importRef,
          (error: unknown) => {
            if (error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notGiven) return null;
            throw error;
          },
        );
        this.logger.info({ event: AnalyticsEvent.historyStarted, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, pastPosts: importRef !== null }, "Channel history started");
        if (importRef) {
          await this.prisma.socialAccount.updateMany({ where: { id: account.id, historyState: "waiting" }, data: { historyState: "importing", historyStartedAt: now, historyEndedAt: null, historyImportRef: importRef, historyRetryAt: null } });
          return;
        }
        await this.prisma.socialAccount.updateMany({ where: { id: account.id }, data: { historyStartedAt: now, historyEndedAt: null } });
      } else {
        const state = account.historyImportRef ? await provider.postsImport(account.historyImportRef) : "failed";
        if (state === "running") {
          if (account.historyStartedAt && now.getTime() - account.historyStartedAt.getTime() < HISTORY_STUCK_MINUTES * MINUTE_MS) return;
          throw new Error("The provider's fetch of past posts did not finish");
        }
        if (state === "failed") throw new Error("The provider's fetch of past posts failed");
      }
      const counts = await this.numbers.read(provider, account);
      await this.prisma.socialAccount.updateMany({ where: { id: account.id }, data: { historyState: "ready", historyEndedAt: this.clock.now(), historyAttempts: 0, historyRetryAt: null, historyImportRef: null } });
      this.logger.info({ event: AnalyticsEvent.historyDone, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, ...counts }, "Channel history brought in");
    } catch (error) {
      if (await this.lostSignIn(account, error)) return;
      const attempts = account.historyAttempts + 1;
      const failed = attempts >= HISTORY_ATTEMPTS;
      await this.prisma.socialAccount.updateMany({
        where: { id: account.id },
        data: { historyState: failed ? "failed" : "waiting", historyAttempts: attempts, historyImportRef: null, historyEndedAt: failed ? now : null, historyRetryAt: failed ? null : new Date(now.getTime() + HISTORY_RETRY_MINUTES * MINUTE_MS) },
      });
      const fields = { workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, attempt: attempts, errorCode: errorCodeOf(error), ...(error instanceof ProviderError ? {} : { err: error }) };
      if (failed) this.logger.error({ event: AnalyticsEvent.historyFailed, ...fields }, "Channel history not brought in");
      else this.logger.warn({ event: AnalyticsEvent.historyRetryLater, ...fields }, "Channel history will be tried again");
    }
  }

  private async readSafely(provider: SocialProvider, account: SyncAccount): Promise<void> {
    try {
      await this.numbers.read(provider, account);
    } catch (error) {
      if (await this.lostSignIn(account, error)) return;
      const now = this.clock.now();
      await this.prisma.socialAccount.updateMany({ where: { id: account.id }, data: { numbersDueAt: new Date(now.getTime() + READ_RETRY_MINUTES * MINUTE_MS), numbersFailures: { increment: 1 } } });
      await this.counters.add("analytics_reads_failed");
      this.logger.warn({ event: AnalyticsEvent.numbersFailed, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, failures: account.numbersFailures + 1, errorCode: errorCodeOf(error), ...(error instanceof ProviderError ? {} : { err: error }) }, "Channel numbers not read");
    }
  }

  private async audienceSafely(provider: SocialProvider, account: SyncAccount): Promise<void> {
    try {
      await this.audience.read(provider, account);
    } catch (error) {
      if (await this.lostSignIn(account, error)) return;
      // The last good reading stays shown.
      await this.prisma.socialAccount.updateMany({ where: { id: account.id }, data: { audienceDueAt: new Date(this.clock.now().getTime() + AUDIENCE_RETRY_DAYS * DAY_MS) } });
      this.logger.warn({ event: AnalyticsEvent.audienceFailed, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, errorCode: errorCodeOf(error), ...(error instanceof ProviderError ? {} : { err: error }) }, "Channel audience not read");
    }
  }

  /** The channel no longer takes the account's sign-in: it is marked, and left alone until the person connects it again. */
  private async lostSignIn(account: SyncAccount, error: unknown): Promise<boolean> {
    if (!(error instanceof ProviderRejected && error.errorCode === SocialErrorCode.reconnectNeeded)) return false;
    await this.accounts.lostSignIn(account.accountRef);
    return true;
  }
}
