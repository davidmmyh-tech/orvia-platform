import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { Prisma } from "../../../../generated/prisma/client";
import type { FeedbackReason } from "../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { FeedbackEvent } from "../../../customer/ai/ai.module";
import type { AiFeedbackDetailDto, AiFeedbackItemDto, AiFeedbackNumbersDto, AiFeedbackNumbersRowDto, AiFeedbackPageDto, AiFeedbackQueryDto, AiFeedbackRequestDto } from "./ai-feedback.dto";

const PAGE_SIZE = 50;
const NOTES_START = 120;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 30;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such feedback");

/** The first line of the notes, cut short, for the list. */
export const notesStart = (notes: string | null): string | null => {
  const line = notes?.split(/\r?\n/).find((part) => part.trim() !== "")?.trim();
  if (!line) return null;
  return line.length > NOTES_START ? `${line.slice(0, NOTES_START - 1)}…` : line;
};

/** A UTC day range as instants: from the start of `from` to the end of `to`. */
export const dayRange = (from: string | undefined, to: string | undefined): { gte?: Date; lt?: Date } => ({
  ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
  ...(to ? { lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY_MS) } : {}),
});

interface NumbersInput {
  model: string | null;
  action: string;
  rating: "good" | "not_good";
  reportReason: FeedbackReason | null;
  hasNotes: boolean;
  credits: number | null;
}

/** Per model and action: the counts, the reports by reason, and what a good output costs in credits. */
export function feedbackNumbers(items: NumbersInput[]): AiFeedbackNumbersRowDto[] {
  const groups = new Map<string, { row: AiFeedbackNumbersRowDto; credits: number; reasons: Map<FeedbackReason, number> }>();
  for (const item of items) {
    const key = `${item.model ?? ""}\u0000${item.action}`;
    let group = groups.get(key);
    if (!group) {
      group = { row: { model: item.model, action: item.action, good: 0, notGood: 0, reports: 0, notes: 0, reasons: [], creditsPerGood: null }, credits: 0, reasons: new Map() };
      groups.set(key, group);
    }
    if (item.rating === "good") group.row.good += 1;
    else group.row.notGood += 1;
    if (item.reportReason) {
      group.row.reports += 1;
      group.reasons.set(item.reportReason, (group.reasons.get(item.reportReason) ?? 0) + 1);
    }
    if (item.hasNotes) group.row.notes += 1;
    group.credits += item.credits ?? 0;
  }
  return [...groups.values()]
    .map(({ row, credits, reasons }) => ({
      ...row,
      reasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)),
      creditsPerGood: row.good > 0 ? Math.round((credits / row.good) * 10) / 10 : null,
    }))
    .sort((a, b) => b.good + b.notGood - (a.good + a.notGood) || (a.model ?? "").localeCompare(b.model ?? "") || a.action.localeCompare(b.action));
}

const itemSelect = {
  id: true,
  createdAt: true,
  workspaceId: true,
  outputKind: true,
  action: true,
  model: true,
  provider: true,
  role: true,
  rating: true,
  reportReason: true,
  notes: true,
  status: true,
  workspace: { select: { name: true } },
} as const;

type ItemRow = Prisma.OutputFeedbackGetPayload<{ select: typeof itemSelect }>;

const toItem = ({ notes, workspace, ...row }: ItemRow): AiFeedbackItemDto => ({ ...row, workspaceName: workspace.name, notesStart: notesStart(notes) });

/**
 * Staff's side of output feedback (docs/features/output-feedback.md): read, mark reviewed, note,
 * and delete on request. Feedback never changes a setting by itself. Notes are never logged.
 */
@Injectable()
export class AiFeedback {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiFeedback.name);
  }

  async list(query: AiFeedbackQueryDto): Promise<AiFeedbackPageDto> {
    const page = query.page ?? 1;
    const created = dayRange(query.from, query.to);
    const where: Prisma.OutputFeedbackWhereInput = {
      rating: query.rating,
      reportReason: query.reportReason,
      model: query.model,
      action: query.action,
      status: query.status,
      workspaceId: query.workspaceId,
      ...(created.gte || created.lt ? { createdAt: created } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.outputFeedback.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: itemSelect }),
      this.prisma.outputFeedback.count({ where }),
    ]);
    return { items: rows.map(toItem), total, page, pageSize: PAGE_SIZE };
  }

  async get(id: string): Promise<AiFeedbackDetailDto> {
    const row = await this.prisma.outputFeedback.findUnique({
      where: { id },
      select: { ...itemSelect, outputId: true, credits: true, staffNote: true, reviewedAt: true, createdBy: { select: { name: true } }, reviewedBy: { select: { displayName: true } } },
    });
    if (!row) throw notFound();
    const { outputId, credits, staffNote, reviewedAt, createdBy, reviewedBy, ...item } = row;
    const output = await this.prisma.chatMessage.findUnique({ where: { id: outputId }, select: { content: true, status: true, createdAt: true } });
    return { ...toItem(item), notes: item.notes, givenBy: createdBy?.name ?? null, credits, output, staffNote, reviewedAt, reviewedBy: reviewedBy?.displayName ?? null };
  }

  /**
   * What the person asked: for a chat reply, the message it answered. A business's own words, so
   * each opening is recorded.
   */
  async request(id: string, actorId: string): Promise<AiFeedbackRequestDto> {
    const row = await this.prisma.outputFeedback.findUnique({ where: { id }, select: { outputId: true, workspaceId: true } });
    if (!row) throw notFound();
    const reply = await this.prisma.chatMessage.findUnique({ where: { id: row.outputId }, select: { conversationId: true, createdAt: true } });
    const asked = reply
      ? await this.prisma.chatMessage.findFirst({ where: { conversationId: reply.conversationId, role: "user", createdAt: { lte: reply.createdAt } }, orderBy: { createdAt: "desc" }, select: { content: true } })
      : null;
    await this.audit.record({ actor: staffActor(actorId), action: AuditAction.feedbackRequestViewed, target: { type: AuditTarget.outputFeedback, id }, after: { workspaceId: row.workspaceId } });
    this.logger.info({ event: FeedbackEvent.requestViewed, feedbackId: id, workspaceId: row.workspaceId, actorId }, "Feedback request viewed");
    return { request: asked?.content ?? null };
  }

  /** Marks it reviewed and sets the internal note. Doing it again changes the note and keeps the first review. */
  async review(id: string, staffNote: string | null | undefined, actorId: string): Promise<AiFeedbackDetailDto> {
    const note = staffNote?.trim() || null;
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.outputFeedback.findUnique({ where: { id }, select: { status: true, staffNote: true } });
      if (!row) throw notFound();
      const first = row.status !== "reviewed";
      if (!first && row.staffNote === note) return;
      await tx.outputFeedback.update({ where: { id }, data: { status: "reviewed", staffNote: note, ...(first ? { reviewedById: actorId, reviewedAt: this.clock.now() } : {}) } });
      // Whether a note was written, never its text: the audit log is read more widely than this page.
      await this.audit.record(
        { actor: staffActor(actorId), action: AuditAction.feedbackReviewed, target: { type: AuditTarget.outputFeedback, id }, before: { status: row.status, noted: row.staffNote !== null }, after: { status: "reviewed", noted: note !== null } },
        tx,
      );
    });
    this.logger.info({ event: FeedbackEvent.reviewed, feedbackId: id, actorId }, "Feedback reviewed");
    return this.get(id);
  }

  /** On request (the notes can hold personal data). Staff admins. */
  async remove(id: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.outputFeedback.findUnique({ where: { id }, select: { workspaceId: true, rating: true, reportReason: true, model: true, action: true } });
      if (!row) throw notFound();
      await tx.outputFeedback.delete({ where: { id } });
      await this.audit.record({ actor: staffActor(actorId), action: AuditAction.feedbackDeleted, target: { type: AuditTarget.outputFeedback, id }, before: row }, tx);
    });
    this.logger.info({ event: FeedbackEvent.deleted, feedbackId: id, actorId }, "Feedback deleted");
  }

  async numbers(from: string | undefined, to: string | undefined): Promise<AiFeedbackNumbersDto> {
    const today = this.clock.now().toISOString().slice(0, 10);
    const range = { from: from ?? new Date(this.clock.now().getTime() - DEFAULT_DAYS * DAY_MS).toISOString().slice(0, 10), to: to ?? today };
    const rows = await this.prisma.outputFeedback.findMany({ where: { createdAt: dayRange(range.from, range.to) }, select: { model: true, action: true, rating: true, reportReason: true, notes: true, credits: true } });
    return { ...range, rows: feedbackNumbers(rows.map(({ notes, ...row }) => ({ ...row, hasNotes: notes !== null }))) };
  }
}
