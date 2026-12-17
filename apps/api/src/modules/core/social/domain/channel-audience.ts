import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderRejected } from "@/infra/providers/provider-error";
import { type SocialAudienceSegment, SocialErrorCode, type SocialProvider } from "@/infra/providers/social/social.port";
import { AnalyticsEvent } from "./analytics.events";
import { AUDIENCE_EVERY_DAYS, AUDIENCE_NOT_GIVEN_DAYS, dateOf, DAY_MS, dayOf } from "./analytics-rules";
import type { SyncAccount } from "./channel-numbers";

/**
 * Reads who follows a channel, once a week, and keeps each reading
 * (docs/features/social-analytics.md, The audience): the channels give it live only. Shares of a
 * crowd, never a person. A reading replaces one made the same day.
 */
@Injectable()
export class ChannelAudienceReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChannelAudienceReader.name);
  }

  /** Throws what the provider throws, except that the channel gives none for this account: that is an answer, kept. */
  async read(provider: SocialProvider, account: SyncAccount): Promise<void> {
    const now = this.clock.now();
    let segments: SocialAudienceSegment[] | null;
    try {
      segments = await provider.audience(account.accountRef);
    } catch (error) {
      if (!(error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notGiven)) throw error;
      segments = null;
    }
    const state = segments === null ? "not_given" : segments.length === 0 ? "empty" : "given";
    const readOn = dateOf(dayOf(now));
    await this.prisma.$transaction(async (tx) => {
      if (segments && segments.length > 0) {
        await tx.channelAudience.deleteMany({ where: { accountId: account.id, readOn } });
        await tx.channelAudience.createMany({ data: segments.map((segment) => ({ accountId: account.id, readOn, ...segment })), skipDuplicates: true });
      }
      await tx.socialAccount.updateMany({ where: { id: account.id }, data: { audienceReadAt: now, audienceState: state, audienceDueAt: new Date(now.getTime() + (state === "not_given" ? AUDIENCE_NOT_GIVEN_DAYS : AUDIENCE_EVERY_DAYS) * DAY_MS) } });
    });
    this.logger.info({ event: AnalyticsEvent.audienceRead, workspaceId: account.workspaceId, accountId: account.id, channel: account.channel, state, segments: segments?.length ?? 0 }, "Channel audience read");
  }
}
