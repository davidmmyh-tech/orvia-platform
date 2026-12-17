import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { SOCIAL_AUDIENCE_KINDS, type SocialChannel } from "@/infra/providers/social/social.port";
import { dayOf, SocialAccounts } from "@/modules/core/social/social.module";
import type { AnalyticsAudienceDto } from "./analytics.dto";

/**
 * Who follows a channel, from the latest weekly reading that held anything
 * (docs/features/social-analytics.md, The audience). Shares of a crowd, never a person.
 */
@Injectable()
export class AnalyticsAudienceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: SocialAccounts,
  ) {}

  async of(workspaceId: string, channel: SocialChannel): Promise<AnalyticsAudienceDto> {
    await this.accounts.open();
    const account = await this.prisma.socialAccount.findUnique({ where: { workspaceId_channel: { workspaceId, channel } }, select: { id: true, audienceState: true } });
    if (!account) return { channel, state: "not_connected", readOn: null, kinds: [] };
    const latest = await this.prisma.channelAudience.findFirst({ where: { accountId: account.id }, orderBy: { readOn: "desc" }, select: { readOn: true } });
    const rows = latest ? await this.prisma.channelAudience.findMany({ where: { accountId: account.id, readOn: latest.readOn }, orderBy: { share: "desc" } }) : [];
    return {
      channel,
      state: account.audienceState ?? "not_read",
      readOn: latest ? dayOf(latest.readOn) : null,
      kinds: SOCIAL_AUDIENCE_KINDS.flatMap((kind) => {
        const segments = rows.filter((row) => row.kind === kind).map((row) => ({ segment: row.segment, share: row.share }));
        return segments.length > 0 ? [{ kind, segments }] : [];
      }),
    };
  }
}
