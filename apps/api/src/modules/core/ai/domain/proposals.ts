import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { manages, type Membership } from "@/modules/core/accounts/accounts.module";
import { ChatEvent } from "./ai.events";
import type { ChatProposalDto, ProposalStatus } from "./chat.dto";
import { ProposalKinds } from "./proposal-kinds";
import { splitProposals, type WrittenProposal } from "./proposal-rules";

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such proposal in this workspace");
const decided = () => new AppException(ErrorCode.proposal_decided, HttpStatus.CONFLICT, "The proposal was already confirmed or dismissed");
const refused = () => new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only the owner and admins confirm this work");

const select = { id: true, workspaceId: true, kind: true, payload: true, status: true, errorCode: true, result: true, message: { select: { conversationId: true } } } as const;
type Row = Prisma.ChatProposalGetPayload<{ select: typeof select }>;

/**
 * Work the Team lead proposed (docs/features/ai-and-chat.md, Proposals): kept with its reply,
 * checked by its kind's schema, and done only when a person confirms it, by the module whose work
 * it is (ProposalKinds).
 */
@Injectable()
export class Proposals {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kinds: ProposalKinds,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Proposals.name);
  }

  /**
   * The proposals worth keeping from an answer: of a kind offered now, that its schema reads, and
   * naming no picture but those sent in its chat (`sent`, ProposalKind.keepPictures).
   */
  async read(written: readonly WrittenProposal[], sent: ReadonlySet<string>): Promise<Array<{ kind: string; payload: unknown }>> {
    const offered = new Map((await this.kinds.offered()).map((kind) => [kind.kind, kind]));
    return written.flatMap(({ kind, payload }) => {
      const of = offered.get(kind);
      const parsed = of?.schema.safeParse(payload);
      if (!of || !parsed?.success) return [];
      const kept = of.keepPictures ? of.keepPictures(parsed.data, sent) : parsed.data;
      return kept === null ? [] : [{ kind, payload: kept }];
    });
  }

  /**
   * Saved replies that still hold a proposal block (written before a block opened with the kind
   * alone was read, 2026-12-23): the block comes off the reply's text and becomes the card it was
   * meant to be, once. Returns whether any reply changed, so the caller reads them again.
   */
  async adoptWritten(workspaceId: string, replies: ReadonlyArray<{ id: string; content: string }>, sent: ReadonlySet<string>): Promise<boolean> {
    const holding = replies.filter((reply) => reply.content.includes("```"));
    if (holding.length === 0) return false;
    const kinds = (await this.kinds.offered()).map((kind) => kind.kind);
    let changed = false;
    for (const reply of holding) {
      const { text, proposals: written } = splitProposals(reply.content, kinds);
      // Unchanged: it holds no block of a kind (an ordinary block of code stays as written).
      if (text === reply.content.replace(/\n{3,}/g, "\n\n").trim()) continue;
      const kept = await this.read(written, sent);
      const now = this.clock.now();
      await this.prisma.$transaction(async (tx) => {
        // Only the reply as it was read: two people opening the chat at once make one card.
        const { count } = await tx.chatMessage.updateMany({ where: { id: reply.id, content: reply.content }, data: { content: text } });
        if (count === 0) return;
        await tx.chatProposal.createMany({ data: kept.map(({ kind, payload }) => ({ messageId: reply.id, workspaceId, kind, payload: payload as Prisma.InputJsonObject, createdAt: now })) });
        changed = true;
        this.logger.info({ event: ChatEvent.proposalsAdopted, workspaceId, messageId: reply.id, proposals: kept.length }, "Proposal blocks of a saved reply made cards");
      });
    }
    return changed;
  }

  /** The proposals of these replies, by reply id, as the caller sees them. */
  async ofMessages(caller: Membership, messageIds: readonly string[]): Promise<Map<string, ChatProposalDto[]>> {
    if (messageIds.length === 0) return new Map();
    const rows = await this.prisma.chatProposal.findMany({ where: { messageId: { in: [...messageIds] } }, orderBy: { createdAt: "asc" }, select: { ...select, messageId: true } });
    const out = new Map<string, ChatProposalDto[]>();
    for (const { messageId, ...row } of rows) out.set(messageId, [...(out.get(messageId) ?? []), await this.toDto(row, caller)]);
    return out;
  }

  /** Does the work, through its kind's module. A refusal is kept on the card (`failed`) and can be tried again. */
  async confirm(caller: Membership, userId: string, proposalId: string): Promise<ChatProposalDto> {
    const workspaceId = caller.workspaceId!;
    const row = await this.find(workspaceId, proposalId);
    if (row.status === "confirmed" || row.status === "dismissed") throw decided();
    const kind = this.kinds.of(row.kind);
    if (!kind) throw notFound();
    if (kind.managersOnly && !manages(caller.role)) throw refused();
    // Read again: the kind's rules may have changed since it was proposed.
    const parsed = kind.schema.safeParse(row.payload);
    if (!parsed.success) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The proposal no longer reads as its kind");
    // One confirmation at a time: a second click finds it taken.
    const taken = await this.prisma.chatProposal.updateMany({ where: { id: row.id, status: { in: ["open", "failed"] } }, data: { status: "confirming" } });
    if (taken.count === 0) throw decided();
    const now = this.clock.now();
    try {
      const result = await kind.confirm({ caller, userId, workspaceId, conversationId: row.message.conversationId }, parsed.data);
      const saved = await this.prisma.chatProposal.update({ where: { id: row.id }, data: { status: "confirmed", errorCode: null, result: { ...result }, decidedById: userId, decidedAt: now }, select });
      this.logger.info({ event: ChatEvent.proposalConfirmed, workspaceId, proposalId: row.id, kind: row.kind, actorId: userId }, "Proposal confirmed");
      return this.toDto(saved, caller);
    } catch (error) {
      const code = error instanceof AppException ? error.errorCode : "failed";
      await this.prisma.chatProposal.update({ where: { id: row.id }, data: { status: "failed", errorCode: code }, select: { id: true } });
      this.logger.warn({ event: ChatEvent.proposalFailed, workspaceId, proposalId: row.id, kind: row.kind, errorCode: code, ...(error instanceof AppException ? {} : { err: error }) }, "Proposal not done");
      throw error;
    }
  }

  /**
   * Changes what a proposal holds before it is confirmed (plan 15, stage 6): checked by its kind's
   * schema, as the Team lead's own was. Only an open or failed proposal; by anyone who may confirm it.
   */
  async edit(caller: Membership, proposalId: string, payload: unknown): Promise<ChatProposalDto> {
    const row = await this.find(caller.workspaceId!, proposalId);
    if (row.status === "confirmed" || row.status === "dismissed") throw decided();
    const kind = this.kinds.of(row.kind);
    if (!kind) throw notFound();
    if (kind.managersOnly && !manages(caller.role)) throw refused();
    const parsed = kind.schema.safeParse(payload);
    if (!parsed.success) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The proposal does not read as its kind", parsed.error.issues.slice(0, 10).map((issue) => ({ field: issue.path.join(".") || "payload", rule: issue.code })));
    const saved = await this.prisma.chatProposal.update({ where: { id: row.id }, data: { payload: parsed.data as Prisma.InputJsonObject, status: "open", errorCode: null }, select });
    return this.toDto(saved, caller);
  }

  async dismiss(caller: Membership, userId: string, proposalId: string): Promise<ChatProposalDto> {
    const workspaceId = caller.workspaceId!;
    const row = await this.find(workspaceId, proposalId);
    const taken = await this.prisma.chatProposal.updateMany({ where: { id: row.id, status: { in: ["open", "failed"] } }, data: { status: "dismissed", decidedById: userId, decidedAt: this.clock.now() } });
    if (taken.count === 0) throw decided();
    return this.toDto({ ...row, status: "dismissed" }, caller);
  }

  private async find(workspaceId: string, proposalId: string): Promise<Row> {
    const row = await this.prisma.chatProposal.findFirst({ where: { id: proposalId, workspaceId }, select });
    if (!row) throw notFound();
    return row;
  }

  /**
   * A kind a chat holds one of (`replaces`) was proposed again in `messageId`: the ones still
   * open before it in the conversation are put aside, by nobody (`decidedById` stays empty).
   */
  async putAside(conversationId: string, messageId: string, kinds: readonly string[]): Promise<number> {
    const replacing = [...new Set(kinds)].filter((kind) => this.kinds.of(kind)?.replaces);
    if (replacing.length === 0) return 0;
    const { count } = await this.prisma.chatProposal.updateMany({ where: { kind: { in: replacing }, status: { in: ["open", "failed"] }, messageId: { not: messageId }, message: { conversationId } }, data: { status: "dismissed", decidedAt: this.clock.now() } });
    return count;
  }

  private async toDto(row: Row, caller: Membership): Promise<ChatProposalDto> {
    const kind = this.kinds.of(row.kind);
    // A confirmation cut short by a restart shows as open again: it can be tried again.
    const status = (row.status === "confirming" ? "open" : row.status) as ProposalStatus;
    // Said only while there is still something to decide; a note that cannot be worked out is left out, never in the way.
    const parsed = status === "open" || status === "failed" ? kind?.schema.safeParse(row.payload) : null;
    const notes = parsed?.success && kind?.notes ? await kind.notes(row.workspaceId, parsed.data).catch(() => []) : [];
    return {
      notes, id: row.id, kind: row.kind, payload: row.payload as Record<string, unknown>, status, errorCode: row.errorCode, result: (row.result as ChatProposalDto["result"]) ?? null, canConfirm: !!kind && (!kind.managersOnly || manages(caller.role)) };
  }
}
