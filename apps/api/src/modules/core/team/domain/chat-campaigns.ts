import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { Proposals } from "@/modules/core/ai/ai.module";

/** Where a campaign's plan is: not made yet, waiting for the person, or approved. */
type PlanState = "none" | "draft" | "approved";

/** A campaign of a chat. `own`: the chat is its own; else it was started from the chat and has a chat of its own. */
export interface ChatCampaign {
  id: string;
  title: string;
  own: boolean;
  plan: PlanState;
}

/** A proposed campaign, as far as where it goes: the tasks it says it changes, and whether it says it stands by itself. */
export interface ProposedCampaign {
  separate?: boolean | null;
  tasks: ReadonlyArray<{ changes?: string | null }>;
}

/** Where a proposed campaign goes: into one there is (`campaignId`), or a new one: `apart` when the chat has one already, else the chat's own. */
export interface CampaignPlace {
  campaignId: string | null;
  apart: boolean;
  /** The plan of the campaign it goes into: an approved one is changed, a draft is written over. "none" for a new campaign. */
  plan: PlanState;
}

/**
 * The campaigns of a chat (docs/features/ai-and-chat.md, Campaigns): its own, and the ones started
 * from it that stand by themselves. It is the one answer to which of them a proposed campaign goes
 * to, for what its card says and replaces and for confirming it alike.
 */
@Injectable()
export class ChatCampaigns {
  constructor(
    private readonly prisma: PrismaService,
    private readonly proposals: Proposals,
  ) {}

  /** The chat's own campaign first, then the ones started from it, the oldest first. */
  async of(workspaceId: string, conversationId: string): Promise<ChatCampaign[]> {
    const rows = await this.prisma.campaign.findMany({
      where: { workspaceId, OR: [{ conversation: { id: conversationId } }, { id: { in: await this.proposals.startedBy(workspaceId, conversationId) } }] },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, conversation: { select: { id: true } }, plan: { select: { status: true } } },
    });
    const read = rows.map((row): ChatCampaign => ({ id: row.id, title: row.title, own: row.conversation?.id === conversationId, plan: row.plan?.status ?? "none" }));
    return [...read.filter((each) => each.own), ...read.filter((each) => !each.own)];
  }

  /**
   * The campaign that holds a task the proposed one changes; else, for one that stands by itself
   * in a chat that has a campaign, a new one apart from it; else the chat's own.
   */
  async placeOf(workspaceId: string, conversationId: string, proposed: ProposedCampaign): Promise<CampaignPlace> {
    const campaigns = await this.of(workspaceId, conversationId);
    const named = proposed.tasks.flatMap((task) => (task.changes ? [task.changes] : []));
    const changed = named.length > 0 ? await this.prisma.campaignTask.findFirst({ where: { id: { in: named }, workspaceId, campaignId: { in: campaigns.map((each) => each.id) } }, select: { campaignId: true } }) : null;
    const own = campaigns.find((each) => each.own);
    const into = changed ? campaigns.find((each) => each.id === changed.campaignId) : proposed.separate ? undefined : own;
    return { campaignId: into?.id ?? null, apart: into === undefined && own !== undefined, plan: into?.plan ?? "none" };
  }
}
