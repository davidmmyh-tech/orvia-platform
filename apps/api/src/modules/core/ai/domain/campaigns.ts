import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { AI_IMAGE_MAX_COUNT } from "./ai-image-rules";
import { AiRunner } from "./ai-runner";
import { MediaRunner } from "./media-runner";
import { ChatEvent } from "./ai.events";
import type { CampaignDto, CampaignListDto } from "./campaign.dto";
import type { ChatAccessDto } from "./chat.dto";
import { campaignStateOf } from "./campaign-rules";
import { CHAT_ROLE, mayDelete, READ_MESSAGES_MAX, readWindow, SAID, SUMMARY_MAX_WORDS, titleOf, wordCount } from "./chat-rules";
import { RunningReplies } from "./running-replies";

const LIST_LIMIT = 100;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such campaign in this workspace");
const closed = () => new AppException(ErrorCode.ai_chat_closed, HttpStatus.FORBIDDEN, "Chat is off (flag ai_chat)");

const campaignSelect = {
  id: true,
  title: true,
  goal: true,
  creditsUsed: true,
  createdAt: true,
  updatedAt: true,
  createdById: true,
  createdBy: { select: { name: true } },
  conversation: { select: { id: true, summary: true } },
  plan: { select: { status: true } },
  tasks: { select: { status: true } },
} as const;

type CampaignRow = {
  id: string;
  title: string;
  goal: string;
  creditsUsed: number;
  createdAt: Date;
  updatedAt: Date;
  createdById: string | null;
  createdBy: { name: string } | null;
  conversation: { id: string; summary: string } | null;
  plan: { status: string } | null;
  tasks: { status: string }[];
};

/** For whom the answer is: what they may do with a campaign depends on them. */
interface Reader {
  caller: Membership;
  userId: string;
}

const toDto = ({ createdBy, createdById, conversation, plan, tasks, ...row }: CampaignRow, { caller, userId }: Reader): CampaignDto => ({
  ...row,
  state: campaignStateOf(plan?.status === "approved", tasks.map((task) => task.status)),
  conversationId: conversation!.id,
  // The working summary is the chat's (plan 15): a campaign shows its chat's.
  summary: conversation!.summary,
  startedByName: createdBy?.name ?? null,
  canDelete: mayDelete(caller.role, createdById, userId),
});

/**
 * A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns): each starts from a goal a
 * person writes and has one chat. Starting one needs a complete brief, because every reply in it
 * starts from the brief.
 */
@Injectable()
export class Campaigns {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly briefs: Briefs,
    private readonly flags: FeatureFlags,
    private readonly running: RunningReplies,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Campaigns.name);
  }

  /** With what the composer needs to know: whether the team can reply, and whether it reads pictures. */
  async list(reader: Reader): Promise<CampaignListDto> {
    const workspaceId = reader.caller.workspaceId!;
    const [access, rows] = await Promise.all([
      this.access(workspaceId),
      this.prisma.campaign.findMany({ where: { workspaceId }, orderBy: { updatedAt: "desc" }, take: LIST_LIMIT, select: campaignSelect }),
    ]);
    return { ...access, campaigns: rows.map((row) => toDto(row, reader)) };
  }

  /** What the composer needs to know, wherever a chat is shown (the campaigns' list and the chats' list answer it alike). */
  async access(workspaceId: string): Promise<ChatAccessDto> {
    const [open, available, readsImages, briefReady, hears] = await Promise.all([this.flags.isEnabled("ai_chat"), this.runner.available(), this.runner.readsImages(), this.briefs.ready(workspaceId), this.media.hears()]);
    const replies = !open ? "closed" : available ? "open" : "unavailable";
    return { replies, role: CHAT_ROLE, briefReady, pictures: replies === "open" && readsImages === true, maxPictures: AI_IMAGE_MAX_COUNT, voice: replies === "open" && hears };
  }

  async get(reader: Reader, campaignId: string): Promise<CampaignDto> {
    const row = await this.prisma.campaign.findFirst({ where: { id: campaignId, workspaceId: reader.caller.workspaceId! }, select: campaignSelect });
    if (!row) throw notFound();
    return toDto(row, reader);
  }

  /** Refuses with `not_found` a campaign that is not this workspace's. */
  async assertIn(workspaceId: string, campaignId: string): Promise<void> {
    if ((await this.prisma.campaign.count({ where: { id: campaignId, workspaceId } })) === 0) throw notFound();
  }

  /** What a plan is written from: the goal, the working summary and the messages it does not hold, the chat's latest among them (plan-and-tasks.md). `talk` false: no messages. */
  async forPlanning(workspaceId: string, campaignId: string, talk = true): Promise<{ goal: string; summary: string; messages: { role: "user" | "assistant"; content: string }[] }> {
    const campaign = await this.prisma.campaign.findFirst({ where: { id: campaignId, workspaceId }, select: { goal: true, conversation: { select: { id: true, summary: true, summarizedThroughId: true } } } });
    if (!campaign) throw notFound();
    if (!talk) return { goal: campaign.goal, summary: campaign.conversation!.summary, messages: [] };
    const messages = await this.prisma.chatMessage.findMany({
      where: { conversationId: campaign.conversation!.id, ...SAID },
      orderBy: { createdAt: "desc" },
      take: READ_MESSAGES_MAX,
      select: { id: true, role: true, content: true },
    });
    const read = readWindow(messages.reverse(), campaign.conversation!.summarizedThroughId);
    return { goal: campaign.goal, summary: campaign.conversation!.summary, messages: read.map(({ role, content }) => ({ role, content })) };
  }

  /** Adds what an action made for the campaign cost to its total. */
  async charged(campaignId: string, credits: number): Promise<void> {
    if (credits > 0) await this.prisma.campaign.update({ where: { id: campaignId }, data: { creditsUsed: { increment: credits } }, select: { id: true } });
  }

  /** A new campaign with its empty chat. Refused with `ai_chat_closed`, or `brief_incomplete` until the workspace is prepared. */
  async start(caller: Membership, userId: string, goal: string): Promise<CampaignDto> {
    const workspaceId = caller.workspaceId!;
    if (!(await this.flags.isEnabled("ai_chat"))) throw closed();
    // Throws `brief_incomplete`: a campaign nobody can chat in is not started.
    await this.briefs.compiled(workspaceId);
    const now = this.clock.now();
    const title = titleOf(goal);
    const row = await this.prisma.campaign.create({
      data: { workspaceId, goal, title, createdById: userId, createdAt: now, updatedAt: now, conversation: { create: { workspaceId, title, createdById: userId, createdAt: now, updatedAt: now } } },
      select: campaignSelect,
    });
    this.logger.info({ event: ChatEvent.campaignStarted, accountId: caller.accountId, workspaceId, campaignId: row.id }, "Campaign started");
    return toDto(row, { caller, userId });
  }

  /**
   * The campaign of a chat (plan 15): the one it already belongs to, or a new one from `goal` that
   * takes this chat as its own. Refused like a campaign started from its list.
   */
  async fromChat(caller: Membership, userId: string, conversationId: string, goal: string): Promise<string> {
    const workspaceId = caller.workspaceId!;
    const chat = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { campaignId: true } });
    if (!chat) throw notFound();
    if (chat.campaignId) return chat.campaignId;
    if (!(await this.flags.isEnabled("ai_chat"))) throw closed();
    await this.briefs.compiled(workspaceId);
    const now = this.clock.now();
    const row = await this.prisma.campaign.create({ data: { workspaceId, goal, title: titleOf(goal), createdById: userId, createdAt: now, updatedAt: now, conversation: { connect: { id: conversationId } } }, select: { id: true } });
    this.logger.info({ event: ChatEvent.campaignStarted, accountId: caller.accountId, workspaceId, campaignId: row.id, conversationId }, "Campaign started from a chat");
    return row.id;
  }

  /** A person corrects the working summary: the team reads it as they left it. */
  async correctSummary(reader: Reader, campaignId: string, summary: string): Promise<CampaignDto> {
    if (wordCount(summary) > SUMMARY_MAX_WORDS) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "summary", rule: "maxWords" }]);
    await this.get(reader, campaignId);
    await this.prisma.chatConversation.update({ where: { campaignId }, data: { summary }, select: { id: true } });
    return this.get(reader, campaignId);
  }

  /** Deleted with its chat: by who started it, or the owner and admins. */
  async remove(caller: Membership, userId: string, campaignId: string): Promise<void> {
    const campaign = await this.prisma.campaign.findFirst({ where: { id: campaignId, workspaceId: caller.workspaceId! }, select: { createdById: true, conversation: { select: { id: true } } } });
    if (!campaign) throw notFound();
    if (!mayDelete(caller.role, campaign.createdById, userId)) throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only who started it, or the owner and admins, delete a campaign");
    if (campaign.conversation) await this.running.stop(campaign.conversation.id);
    await this.prisma.campaign.delete({ where: { id: campaignId } });
    this.logger.info({ event: ChatEvent.campaignDeleted, accountId: caller.accountId, campaignId }, "Campaign deleted");
  }
}
