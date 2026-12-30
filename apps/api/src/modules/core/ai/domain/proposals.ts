import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { manages, type Membership } from "@/modules/core/accounts/accounts.module";
import { Realtime } from "@/modules/core/realtime/realtime.module";
import { ChatEvent } from "./ai.events";
import { type Dropped, droppedNote, droppedParts } from "./dropped-rules";
import type { ChatProposalDto, ProposalItemDto, ProposalStatus } from "./chat.dto";
import { NOTES_AFTER_START, type ProposalAsk, type ProposalKind, ProposalKinds, type ProposalNote, type ProposalResult } from "./proposal-kinds";
import { splitProposals, type UnreadBlock, type WrittenProposal } from "./proposal-rules";
import { RunningReplies } from "./running-replies";
import { apartItems, cardNote, type ItemResult, readWork, type ReadWork, standingOf, startedIds, startedWork, statusAfter, storedDropped, storedItems, storedResults, type Talk, UNDECIDED, withReplaced, WORK_KIND, type WorkItem, workPayload } from "./work-rules";

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such proposal in this workspace");
const decided = () => new AppException(ErrorCode.proposal_decided, HttpStatus.CONFLICT, "The proposal was already confirmed or dismissed");
const refused = () => new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only the owner and admins confirm this work");
const held = () => new AppException(ErrorCode.proposal_held, HttpStatus.CONFLICT, "Something was written after the proposal and is being answered");
const outdated = () => new AppException(ErrorCode.proposal_outdated, HttpStatus.CONFLICT, "A newer proposal took its place");

const select = { id: true, workspaceId: true, kind: true, payload: true, status: true, errorCode: true, result: true, replacedById: true, message: { select: { conversationId: true, createdAt: true } } } as const;
type Row = Prisma.ChatProposalGetPayload<{ select: typeof select }>;
/** Where each item stands, as it is stored with its proposal (work-rules.ts `storedResults` reads it back). */
const resultOf = (results: readonly ItemResult[]) => ({ items: results.map((result) => ({ ...result })) }) as Prisma.InputJsonObject;
/** A work as it was read from an answer, with what the model needs to put right what could not be (`help`). */
export interface ReadProposal extends ReadWork {
  help: string;
}
/** Why a block gave nothing to read, for the model. */
const UNREAD_FIX: Record<UnreadBlock, string> = { not_json: "what is inside the block is not one valid JSON object", cut: "the block was cut before its end: write it shorter, with no key left empty" };

/**
 * The work the Team chat proposed (docs/features/ai-and-chat.md, Proposals): kept with its reply
 * as one proposal of items, each checked by its kind's schema, and done only when a person
 * confirms it: each item by the module whose work it is (ProposalKinds), one after the other.
 */
@Injectable()
export class Proposals {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kinds: ProposalKinds,
    private readonly running: RunningReplies,
    private readonly realtime: Realtime,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Proposals.name);
  }

  /** How a block may open besides `proposal <kind>`: with the work's name or an offered kind's alone (proposal-rules.ts). None while nothing can be proposed. */
  async fences(): Promise<string[]> {
    const offered = (await this.kinds.offered()).map((kind) => kind.kind);
    return offered.length > 0 ? [WORK_KIND, ...offered] : [];
  }

  /**
   * The work an answer proposes, or null when it proposes none: its items of a kind offered now,
   * that their schema reads, naming no picture but those sent in its chat or made in it (`sent`,
   * `made`, work-rules.ts `readWork`), and everything of it that could not be read. Before it is read, each kind puts
   * right what it can know for certain (`ProposalKind.prepare`). What the answer wrote in several
   * blocks is one work.
   */
  async read(workspaceId: string, answer: { proposals: readonly WrittenProposal[]; unread: readonly UnreadBlock[] }, sent: ReadonlySet<string>, made: ReadonlySet<string> = new Set()): Promise<ReadProposal | null> {
    if (answer.proposals.length === 0 && answer.unread.length === 0) return null;
    const offered = new Map((await this.kinds.offered()).map((kind) => [kind.kind, kind]));
    let written: WrittenProposal[] = [...answer.proposals];
    const help = new Set<string>();
    for (const kind of offered.values()) {
      if (!kind.prepare || written.length === 0) continue;
      const prepared = await kind.prepare(workspaceId, written);
      written = prepared.written as WrittenProposal[];
      if (prepared.help) help.add(prepared.help);
    }
    const work = readWork(written, offered, sent, made);
    const unread = answer.unread.map((code): Dropped => ({ part: "part", path: "", code, fix: UNREAD_FIX[code] }));
    return { items: work.items, dropped: [...unread, ...work.dropped], help: [...help].join("\n") };
  }

  /**
   * How a work that was read is kept with its reply: one open proposal, with what of it was lost.
   * One of which nothing could be read is kept too, so the person is told and can ask again: it
   * holds no item, is never open and never takes the place of the work before it.
   */
  rowOf(work: ReadProposal | null): { kind: string; status: ProposalStatus; payload: Prisma.InputJsonObject } | null {
    if (!work || (work.items.length === 0 && work.dropped.length === 0)) return null;
    return { kind: WORK_KIND, status: work.items.length > 0 ? "open" : "dismissed", payload: workPayload(work.items, droppedParts(work.dropped)) as Prisma.InputJsonObject };
  }

  /**
   * Saved replies that still hold a proposal block (written before a block opened with the kind
   * alone was read, 2026-12-23): the block comes off the reply's text and becomes the card it was
   * meant to be, once. Returns whether any reply changed, so the caller reads them again.
   */
  async adoptWritten(workspaceId: string, replies: ReadonlyArray<{ id: string; content: string }>, sent: ReadonlySet<string>): Promise<boolean> {
    const holding = replies.filter((reply) => reply.content.includes("```"));
    if (holding.length === 0) return false;
    const kinds = await this.fences();
    let changed = false;
    for (const reply of holding) {
      const { text, ...answer } = splitProposals(reply.content, kinds);
      // Unchanged: it holds no block of a kind (an ordinary block of code stays as written).
      if (text === reply.content.replace(/\n{3,}/g, "\n\n").trim()) continue;
      const row = this.rowOf(await this.read(workspaceId, answer, sent));
      const now = this.clock.now();
      await this.prisma.$transaction(async (tx) => {
        // Only the reply as it was read: two people opening the chat at once make one card.
        const { count } = await tx.chatMessage.updateMany({ where: { id: reply.id, content: reply.content }, data: { content: text } });
        if (count === 0) return;
        if (row) await tx.chatProposal.create({ data: { messageId: reply.id, workspaceId, ...row, createdAt: now }, select: { id: true } });
        changed = true;
        this.logger.info({ event: ChatEvent.proposalsAdopted, workspaceId, messageId: reply.id, proposals: row?.status === "open" ? 1 : 0 }, "Proposal blocks of a saved reply made cards");
      });
    }
    return changed;
  }

  /** The proposals of these replies, by reply id, as the caller sees them. */
  async ofMessages(caller: Membership, messageIds: readonly string[]): Promise<Map<string, ChatProposalDto[]>> {
    if (messageIds.length === 0) return new Map();
    const rows = await this.prisma.chatProposal.findMany({ where: { messageId: { in: [...messageIds] } }, orderBy: { createdAt: "asc" }, select: { ...select, messageId: true } });
    const out = new Map<string, ChatProposalDto[]>();
    const talks = new Map<string, Talk>();
    for (const { messageId, ...row } of rows) {
      const { conversationId } = row.message;
      const talk = talks.get(conversationId) ?? (await this.talk(conversationId));
      talks.set(conversationId, talk);
      out.set(messageId, [...(out.get(messageId) ?? []), await this.toDto(row, caller, talk)]);
    }
    return out;
  }

  /**
   * Hands the work over: each item that has not started is done through its kind's module, in the
   * work's order. An item's refusal is kept on that item and stops no other; what started is
   * recorded as it starts, so confirming again tries only the rest and starts nothing twice.
   * Answers the proposal as it stands: `confirmed` (every item started), `partial` or `failed`.
   * Refused with `proposal_outdated` once a newer one took its place, and with `proposal_held`
   * while something written after it is being answered: the reply may change it.
   */
  async confirm(caller: Membership, userId: string, proposalId: string): Promise<ChatProposalDto> {
    const workspaceId = caller.workspaceId!;
    const row = await this.find(workspaceId, proposalId);
    if (row.replacedById) throw outdated();
    if (!UNDECIDED.includes(row.status) && row.status !== "confirming") throw decided();
    const items = storedItems(row.kind, row.payload);
    if (items.length === 0) throw notFound();
    if (!this.mayConfirm(items, caller)) throw refused();
    if (await this.running.isRunning(row.message.conversationId)) throw held();
    // One confirmation at a time: a second click finds it taken.
    const taken = await this.prisma.chatProposal.updateMany({ where: { id: row.id, status: { in: UNDECIDED } }, data: { status: "confirming" } });
    if (taken.count === 0) throw decided();
    const ask: ProposalAsk = { caller, userId, workspaceId, conversationId: row.message.conversationId };
    const results = storedResults(row, items.length);
    for (const [index, item] of items.entries()) {
      if (results[index]!.state === "started") continue;
      results[index] = await this.start(ask, row.id, index, item);
      // Kept as it happens: a restart in the middle loses no item that started.
      await this.prisma.chatProposal.update({ where: { id: row.id }, data: { result: resultOf(results) }, select: { id: true } });
    }
    const status = statusAfter(results);
    const saved = await this.prisma.chatProposal.update({ where: { id: row.id }, data: { status, errorCode: null, ...(status === "confirmed" ? { decidedById: userId, decidedAt: this.clock.now() } : {}) }, select });
    this.logger.info({ event: ChatEvent.proposalConfirmed, workspaceId, proposalId: row.id, status, items: items.length, started: results.filter((result) => result.state === "started").length, actorId: userId }, "Proposal confirmed");
    return this.changed(saved, caller);
  }

  /** One item, through its kind's own service. Its refusal is the item's answer, never thrown: the items after it still start. */
  private async start(ask: ProposalAsk, proposalId: string, index: number, item: WorkItem): Promise<ItemResult> {
    const refusedWith = (errorCode: string, error?: unknown): ItemResult => {
      this.logger.warn({ event: ChatEvent.proposalFailed, workspaceId: ask.workspaceId, proposalId, item: index, kind: item.kind, errorCode, ...(error === undefined || error instanceof AppException ? {} : { err: error }) }, "A proposal's item not started");
      return { state: "refused", errorCode };
    };
    const kind = this.kinds.of(item.kind);
    if (!kind) return refusedWith(ErrorCode.not_found);
    // Read again: the kind's rules may have changed since it was proposed.
    const parsed = kind.schema.safeParse(item.payload);
    if (!parsed.success) return refusedWith(ErrorCode.validation_failed);
    try {
      return { state: "started", ...(await kind.confirm(ask, parsed.data)) };
    } catch (error) {
      return refusedWith(error instanceof AppException ? error.errorCode : ErrorCode.internal_error, error);
    }
  }

  /**
   * Changes what one item of a proposal holds before it starts (plan 15, stage 6): checked by its
   * kind's schema, as the Team chat's own was. Only while the proposal is undecided and the item
   * has not started; by anyone who may confirm the work, and refused when confirming it would be
   * (`proposal_outdated`, `proposal_held`). An item that was refused waits again.
   */
  async editItem(caller: Membership, proposalId: string, index: number, payload: unknown): Promise<ChatProposalDto> {
    const row = await this.find(caller.workspaceId!, proposalId);
    if (row.replacedById) throw outdated();
    if (!UNDECIDED.includes(row.status)) throw decided();
    const items = storedItems(row.kind, row.payload);
    const results = storedResults(row, items.length);
    const item = items[index];
    const kind = item ? this.kinds.of(item.kind) : null;
    if (!item || !kind) throw notFound();
    if (results[index]!.state === "started") throw decided();
    if (!this.mayConfirm(items, caller)) throw refused();
    if (await this.running.isRunning(row.message.conversationId)) throw held();
    const parsed = kind.schema.safeParse(payload);
    if (!parsed.success) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The item does not read as its kind", parsed.error.issues.slice(0, 10).map((issue) => ({ field: issue.path.join(".") || "payload", rule: issue.code })));
    items[index] = { kind: item.kind, payload: parsed.data as Record<string, unknown> };
    if (apartItems(items, (each) => this.kinds.of(each)).includes(index)) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "This work is made on its own, never beside the other items", [{ field: "payload", rule: "apart" }]);
    results[index] = { state: "waiting" };
    // Stored as a work from now on, whatever it was stored as.
    const data = { kind: WORK_KIND, payload: workPayload(items, storedDropped(row.kind, row.payload)) as Prisma.InputJsonObject, result: resultOf(results), errorCode: null, status: results.some((result) => result.state === "started") ? "partial" : "open" };
    const saved = await this.prisma.chatProposal.update({ where: { id: row.id }, data, select });
    return this.changed(saved, caller);
  }

  /**
   * What became of the work last proposed in a chat, for the model (chat-rules.ts): a card is a
   * button's to confirm, so without this the Team chat cannot know whether anything started, and
   * says what it hopes (seen 2026-12-26: "the campaign is starting now", with nothing confirmed).
   * With it, what the card holds now while it can still be confirmed: the person may have changed
   * it on the card, and a change asked for in words must not lose that (`cardNote`).
   */
  async told(conversationId: string): Promise<string> {
    const row = await this.prisma.chatProposal.findFirst({ where: { message: { conversationId } }, orderBy: { createdAt: "desc" }, select });
    const say = (what: string, lost = "") => `[The work you proposed in this chat]\n${what}${lost ? `\n${lost}` : ""}`;
    if (!row) return say("None yet: no work has been proposed here, so none has started.");
    const items = storedItems(row.kind, row.payload);
    if (items.length === 0) return say("The last work you wrote could not be prepared: the person was told, there is no card, and nothing started. When they still want it, propose it again.");
    const kinds = items.map((item) => item.kind).join(", ");
    const lost = droppedNote(storedDropped(row.kind, row.payload));
    if (["open", "failed", "confirming"].includes(row.status)) return say(`Your last card (${kinds}) ${row.status === "failed" ? "was confirmed and could not start: the card says why, and can be confirmed again" : "waits for the person to confirm it"}. Nothing of it has started.\n${cardNote(items)}`, lost);
    if (row.status === "dismissed") return say(`Your last card (${kinds}) was put aside: nothing of it started.`);
    const results = storedResults(row, items.length);
    const rest = row.status === "partial" ? items.filter((_, index) => results[index]!.state !== "started") : [];
    return say(`The person confirmed your last card (${kinds})${row.status === "partial" ? ", and only a part of it started: the card says which" : ""}. It is with the team; read "tasks" before you say where any of it stands.${rest.length > 0 ? `\n${cardNote(rest)}` : ""}`, lost);
  }

  /** Not now. Of a work that partly started, it leaves the rest: what started stays, and the proposal is `confirmed`. */
  async dismiss(caller: Membership, userId: string, proposalId: string): Promise<ChatProposalDto> {
    const workspaceId = caller.workspaceId!;
    const row = await this.find(workspaceId, proposalId);
    const status = row.status === "partial" ? "confirmed" : "dismissed";
    const taken = await this.prisma.chatProposal.updateMany({ where: { id: row.id, status: row.status === "partial" ? "partial" : { in: ["open", "failed"] } }, data: { status, decidedById: userId, decidedAt: this.clock.now() } });
    if (taken.count === 0) throw decided();
    return this.changed({ ...row, status }, caller);
  }

  /**
   * The chat each of these pieces of work came from, by the work's id: what a confirmed proposal
   * kept of what it started is the one link between a chat and work asked for directly (a
   * campaign has its own chat). Work whose chat was deleted, or whose message was folded into its
   * chat's summary, comes from no chat any more.
   */
  async chatsOf(workspaceId: string, ids: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (ids.length === 0) return out;
    const wanted = new Set(ids);
    for (const row of await this.thatStarted(workspaceId)) {
      for (const id of startedWork(row.result).flatMap(startedIds)) if (wanted.has(id)) out.set(id, row.message.conversationId);
    }
    return out;
  }

  /** The ids of everything the proposals of one chat started. */
  async startedBy(workspaceId: string, conversationId: string): Promise<string[]> {
    return (await this.thatStarted(workspaceId)).filter((row) => row.message.conversationId === conversationId).flatMap((row) => startedWork(row.result).flatMap(startedIds));
  }

  /** A piece of work made again under another id (a store's draft asked for with changes): the card that started it goes on with the new one. */
  async follow(workspaceId: string, target: ProposalResult["target"], from: string, to: string): Promise<void> {
    for (const row of await this.thatStarted(workspaceId)) {
      const result = withReplaced(row.result, target, from, to);
      if (result) await this.prisma.chatProposal.update({ where: { id: row.id }, data: { result: result as Prisma.InputJsonObject }, select: { id: true } });
    }
  }

  /** The proposals of a workspace that started something. Few: a proposal goes with its message, folded away after CHAT_COMPACT_DAYS. */
  private thatStarted(workspaceId: string) {
    return this.prisma.chatProposal.findMany({ where: { workspaceId, status: { in: ["confirmed", "partial", "confirming"] } }, orderBy: { createdAt: "asc" }, select: { id: true, result: true, message: { select: { conversationId: true } } } });
  }

  private async find(workspaceId: string, proposalId: string): Promise<Row> {
    const row = await this.prisma.chatProposal.findFirst({ where: { id: proposalId, workspaceId }, select });
    if (!row) throw notFound();
    return row;
  }

  /**
   * A chat holds one work to decide on: proposed again in `messageId` (the person asked for a
   * change), it takes the place of what was still undecided before it in the conversation, which is
   * then outdated and names it (`replacedById`), decided by nobody (`decidedById` stays empty). One
   * that partly started keeps what started, and only its rest is outdated. In the transaction that
   * keeps the reply, so a chat never shows two to decide on.
   */
  async replaceBefore(tx: Prisma.TransactionClient, conversationId: string, messageId: string): Promise<void> {
    const newer = await tx.chatProposal.findFirstOrThrow({ where: { messageId }, select: { id: true } });
    const before = { messageId: { not: messageId }, message: { conversationId } };
    const data = { decidedAt: this.clock.now(), replacedById: newer.id };
    await tx.chatProposal.updateMany({ where: { ...before, status: { in: ["open", "failed"] } }, data: { ...data, status: "dismissed" } });
    await tx.chatProposal.updateMany({ where: { ...before, status: "partial" }, data: { ...data, status: "confirmed" } });
  }

  /** What was said in a chat, for where its proposals stand. */
  private async talk(conversationId: string): Promise<Talk> {
    const [answering, last] = await Promise.all([
      this.running.isRunning(conversationId),
      this.prisma.chatMessage.findFirst({ where: { conversationId, role: "user" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);
    return { answering, lastSaid: last?.createdAt ?? null };
  }

  /** A proposal a person just changed or decided, as they see it; the others with the chat open read it again. */
  private async changed(row: Row, caller: Membership): Promise<ChatProposalDto> {
    this.realtime.teamChatChanged(row.workspaceId, row.message.conversationId);
    return this.toDto(row, caller, await this.talk(row.message.conversationId));
  }

  /** Whether the caller may confirm a work of these items: one that only the owner and admins confirm makes the whole work theirs. */
  private mayConfirm(items: readonly WorkItem[], caller: Membership): boolean {
    return manages(caller.role) || !items.some((item) => this.kinds.of(item.kind)?.managersOnly);
  }

  private async toDto(row: Row, caller: Membership, talk: Talk): Promise<ChatProposalDto> {
    const items = storedItems(row.kind, row.payload);
    const results = storedResults(row, items.length);
    // A confirmation cut short by a restart shows as it stood: it can be tried again.
    const status = (row.status === "confirming" ? (results.some((result) => result.state === "started") ? "partial" : results.some((result) => result.state === "refused") ? "failed" : "open") : row.status) as ProposalStatus;
    const undecided = UNDECIDED.includes(status);
    const standing = standingOf({ status, replacedById: row.replacedById, proposedAt: row.message.createdAt }, talk);
    const notes = new Set<ProposalNote>();
    const shown: ProposalItemDto[] = [];
    for (const [index, item] of items.entries()) {
      const kind = this.kinds.of(item.kind) as ProposalKind | null;
      const result = results[index]!;
      const parsed = kind?.schema.safeParse(item.payload);
      // Every note while the item is still to start; once it started, only what still holds then (its posts have nowhere to go out). A note that cannot be worked out is left out, never in the way.
      const started = result.state === "started";
      if ((started || undecided) && parsed?.success && kind?.notes) for (const note of await kind.notes({ workspaceId: row.workspaceId, conversationId: row.message.conversationId, started }, parsed.data).catch(() => [])) if (!started || NOTES_AFTER_START.includes(note)) notes.add(note);
      shown.push({
        kind: item.kind,
        role: parsed?.success && kind ? kind.role(parsed.data) : null,
        // As its kind's schema reads it now: an item kept in a shape of before (a video's "from" and "fileIds") is answered in today's, the one shape the apps draw.
        payload: parsed?.success ? (parsed.data as Record<string, unknown>) : item.payload,
        state: result.state,
        target: result.state === "started" ? result.target : null,
        targetId: result.state === "started" ? result.id : null,
        targetIds: result.state === "started" ? startedIds(result) : [],
        errorCode: result.state === "refused" ? result.errorCode : null,
        // Said while it can still be confirmed: once it started, the work it replaced says so itself.
        replaces: undecided && !started && parsed?.success ? ((await kind?.replaces?.(row.workspaceId, row.message.conversationId, parsed.data).catch(() => [])) ?? []) : [],
      });
    }
    return { id: row.id, items: shown, status, dropped: storedDropped(row.kind, row.payload), notes: [...notes], canConfirm: items.length > 0 && items.every((item) => this.kinds.of(item.kind)) && this.mayConfirm(items, caller), standing, replacedById: row.replacedById };
  }
}
