import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { REDIS } from "@/infra/redis/redis.module";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { AiRunner, Campaigns, CHOICES_NOTE, MAKES_NOTE, splitChoices, madeBy } from "@/modules/core/ai/ai.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import type { RoleChatDto, RoleChatExchangeDto, RoleChatMessageDto } from "./role-chat.dto";
import { aboutCampaign, scopeOf, TALK_ACTION, TALK_MAX_TOKENS, TALK_SHOWN, talkSystemTurn, talkWindow } from "./role-chat-rules";
import { can, type RoleId } from "./roles";
import { RoleChatEvent } from "./team.events";

/** A campaign has one conversation with the role that leads its chat: the chat itself (team-roles.md, The registry). */
const inItsChat = () => new AppException(ErrorCode.talk_in_campaign_chat, HttpStatus.CONFLICT, "The role leads the campaign's chat: the conversation about a campaign is there");

/** A role that cannot be talked to alone has no conversation: to a caller it is as if there were no such role here. */
const assertTalks = (role: RoleId) => {
  if (!can(role, "talk")) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "The role cannot be talked to");
};

/** One answer at a time per conversation; the lock outlives the longest answer. */
const ANSWER_LOCK_MS = 5 * 60 * 1000;

const messageSelect = { id: true, role: true, content: true, credits: true, createdAt: true } as const;
type MessageRow = { id: string; role: "user" | "assistant"; content: string; credits: number | null; createdAt: Date };
/** An answer's closing options are answered apart from its text; the row keeps them, so the role reads its own question. */
function toMessage(row: MessageRow): RoleChatMessageDto {
  const { text, choices } = row.role === "assistant" ? splitChoices(row.content) : { text: row.content, choices: [] };
  return { ...row, content: text, choices };
}

/**
 * Working with one role alone (docs/features/team-roles.md, Talking to a role): a conversation
 * with it, in general or about one campaign, where it answers as a specialist in its craft, and
 * the work it made. An answer is an AI action through AiRunner, charged by what it really cost.
 * Message text is never logged.
 */
@Injectable()
export class RoleChats {
  constructor(
    private readonly entitlements: Entitlements,
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    private readonly briefs: Briefs,
    private readonly campaigns: Campaigns,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RoleChats.name);
  }

  /** The conversation with a role, about a campaign or in general. Empty until someone asks. `not_found`: not this workspace's campaign. */
  async get(workspaceId: string, role: RoleId, campaignId: string | null): Promise<RoleChatDto> {
    assertTalks(role);
    if (campaignId) await this.campaigns.assertIn(workspaceId, campaignId);
    if (campaignId && can(role, "lead_chat")) throw inItsChat();
    const latest = await this.prisma.roleChatMessage.findMany({ where: { chat: { workspaceId, role, scope: scopeOf(campaignId) } }, orderBy: { createdAt: "desc" }, take: TALK_SHOWN, select: messageSelect });
    return { messages: latest.reverse().map(toMessage) };
  }

  /**
   * Asks a role. Answers once the answer may start: `run` then writes it, handing each piece to
   * `onText` as it comes, and gives the saved exchange, or null when no answer came (logged; the
   * caller says `ai_unavailable`). Aborting `signal` stops the writing. Refused before anything is charged with
   * `brief_incomplete`, `not_found` (the campaign), `talk_in_campaign_chat` (about a campaign, to the role that leads its chat), `chat_reply_running`,
   * `plan_required`, `credits_exhausted` or `ai_unavailable`. The question and the answer are
   * saved together: when no answer comes, nothing is saved and the person can ask again.
   */
  async ask(caller: Membership, role: RoleId, campaignId: string | null, content: string): Promise<{ run: (signal: AbortSignal, onText: (text: string) => void) => Promise<RoleChatExchangeDto | null> }> {
    await this.entitlements.requireMarketing(caller.accountId);
    const workspaceId = caller.workspaceId!;
    const scope = scopeOf(campaignId);
    assertTalks(role);
    if (campaignId && can(role, "lead_chat")) {
      // Not this workspace's campaign is said first, so the refusal tells nothing about another's.
      await this.campaigns.assertIn(workspaceId, campaignId);
      throw inItsChat();
    }
    // Throws `brief_incomplete`: every answer starts from the brief.
    const brief = await this.briefs.compiled(workspaceId);
    const campaign = campaignId ? await this.campaigns.forPlanning(workspaceId, campaignId, 0) : null;
    const lock = `role-chat:${workspaceId}:${role}:${scope}`;
    if ((await this.redis.set(lock, "1", "PX", ANSWER_LOCK_MS, "NX")) !== "OK") throw new AppException(ErrorCode.chat_reply_running, HttpStatus.CONFLICT, "An answer is already being written");
    const release = () => this.redis.del(lock);
    let started: Awaited<ReturnType<AiRunner["start"]>>;
    try {
      const latest = await this.prisma.roleChatMessage.findMany({ where: { chat: { workspaceId, role, scope } }, orderBy: { createdAt: "desc" }, take: TALK_SHOWN, select: { role: true, content: true } });
      const turns: TextTurn[] = [talkSystemTurn(role, brief, `${MAKES_NOTE}\n${CHOICES_NOTE}`), ...(campaign ? [aboutCampaign(campaign.goal, campaign.summary)] : []), ...talkWindow(latest), { role: "user", content }];
      // People come back to a conversation within the hour, so its system turn is worth keeping in the provider's cache.
      started = await this.runner.start({ accountId: caller.accountId, workspaceId, action: TALK_ACTION, role, turns, maxOutputTokens: TALK_MAX_TOKENS, cache: "1h" });
    } catch (error) {
      await release();
      throw error;
    }
    const run = async (signal: AbortSignal, onText: (text: string) => void): Promise<RoleChatExchangeDto | null> => {
      try {
        const outcome = await started.run(signal, onText);
        if (campaignId) await this.campaigns.charged(campaignId, outcome.credits);
        const text = outcome.text.trim();
        const base = { accountId: caller.accountId, workspaceId, role, about: campaignId ? "campaign" : "general", credits: outcome.credits };
        if (outcome.status !== "complete" || text === "") {
          this.logger.warn({ event: RoleChatEvent.failed, ...base, errorCode: outcome.errorCode ?? (outcome.status === "complete" ? "empty" : outcome.status) }, "Role gave no answer");
          return null;
        }
        const now = this.clock.now();
        const saved = await this.prisma.$transaction(async (tx) => {
          const chat = await tx.roleChat.upsert({ where: { workspaceId_role_scope: { workspaceId, role, scope } }, create: { workspaceId, role, scope, campaignId, createdAt: now, updatedAt: now }, update: { updatedAt: now }, select: { id: true } });
          const message = await tx.roleChatMessage.create({ data: { chatId: chat.id, role: "user", content, createdAt: now }, select: messageSelect });
          // A millisecond later, so the answer always reads after its question.
          const reply = await tx.roleChatMessage.create({ data: { chatId: chat.id, role: "assistant", content: text, credits: outcome.credits, ...madeBy(outcome), createdAt: new Date(now.getTime() + 1) }, select: messageSelect });
          return { message: toMessage(message), reply: toMessage(reply) };
        });
        this.logger.info({ event: RoleChatEvent.answered, ...base }, "Role answered");
        return saved;
      } finally {
        await release();
      }
    };
    return { run };
  }
}
