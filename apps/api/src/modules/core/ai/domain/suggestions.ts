import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { PrismaService } from "@/infra/database/prisma.service";
import { ChatEvent } from "./ai.events";
import { type Suggestion, suggested } from "./suggestion-rules";

/** The most campaigns looked through for what a suggestion is about. */
const CAMPAIGNS_READ = 50;

/** What one module may suggest, from its own facts. A refusal (`AppException`: a flag off, no store yet) is nothing to suggest. */
export type SuggestionSource = (workspaceId: string) => Promise<Suggestion[]>;

/**
 * What the chat suggests doing before it is asked (docs/features/ai-and-chat.md, Suggestions):
 * facts of the business, each said by the module that knows them, which registers here. No model is
 * called and nothing is charged. What cannot be read now is left out: a suggestion is never an error.
 */
@Injectable()
export class Suggestions {
  private readonly sources: SuggestionSource[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Suggestions.name);
  }

  register(source: SuggestionSource): void {
    this.sources.push(source);
  }

  async list(workspaceId: string): Promise<Suggestion[]> {
    const found = await Promise.all(
      this.sources.map(async (source) => {
        try {
          return await source(workspaceId);
        } catch (error) {
          if (!(error instanceof AppException)) this.logger.warn({ event: ChatEvent.suggestionsUnread, workspaceId, err: error }, "What could be suggested could not be read");
          return [];
        }
      }),
    );
    return suggested(found.flat());
  }

  /** What the workspace's campaigns say they are about, the latest first: what one of them names is not suggested again. */
  async campaignTexts(workspaceId: string): Promise<string[]> {
    const campaigns = await this.prisma.campaign.findMany({ where: { workspaceId }, orderBy: { updatedAt: "desc" }, take: CAMPAIGNS_READ, select: { goal: true, tasks: { select: { what: true } } } });
    return campaigns.flatMap((campaign) => [campaign.goal, ...campaign.tasks.map((task) => task.what)]);
  }
}
