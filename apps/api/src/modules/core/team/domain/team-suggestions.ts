import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { SUGGEST_AHEAD_DAYS, Suggestions, weekOf } from "@/modules/core/ai/ai.module";
import { Team } from "./team";

/** What the team's calendar gives the chat to suggest (docs/features/ai-and-chat.md, Suggestions): a connected account and nothing planned to go out for a week. */
@Injectable()
export class TeamSuggestions implements OnModuleInit {
  constructor(
    private readonly suggestions: Suggestions,
    private readonly team: Team,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.suggestions.register(async (workspaceId) => {
      await this.team.assertOpen();
      const now = this.clock.now();
      const [accounts, planned] = await Promise.all([
        this.prisma.socialAccount.count({ where: { workspaceId, state: "connected" } }),
        this.prisma.post.count({ where: { workspaceId, scheduledAt: { gt: now, lte: new Date(now.getTime() + SUGGEST_AHEAD_DAYS * 86_400_000) } } }),
      ]);
      return accounts > 0 && planned === 0 ? [{ kind: "quiet_week", ref: weekOf(now), name: { en: "", ar: "" }, at: null }] : [];
    });
  }
}
