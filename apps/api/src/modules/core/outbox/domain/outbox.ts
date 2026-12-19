import { HttpStatus, Injectable } from "@nestjs/common";
import { Prisma } from "@/generated/prisma/client";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { API_FIRST_MS, BATCH, failureCode, MAX_ATTEMPTS, retryDelay, SENDING_LEASE_MS } from "./outbox-rules";
import type { OutboxMessageDto, OutboxPageDto } from "./outbox.dto";
import { OutboxEvent } from "./outbox.events";

/** Who sends a kind of row. Throws to fail; must accept the same row twice. */
export type OutboxSender = (payload: Record<string, unknown>) => Promise<void>;
/** What a row is written with: the change's own transaction, or the client when the change has none. */
export type OutboxWriter = Pick<Prisma.TransactionClient, "outboxMessage">;

interface Claimed {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
}

const FAILED_SHOWN = 100;

/**
 * The outbox (docs/features/outbox.md): what a committed change still owes to something outside
 * the database, kept in the database with the change so a crash between the two loses nothing.
 * A module writes a row in its change's transaction (`write`), sends it right after the commit
 * (`send`), and says once who sends its kind (`handle`). The worker sends what is left (`drain`).
 */
@Injectable()
export class Outbox {
  private readonly senders = new Map<string, OutboxSender>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Outbox.name);
  }

  /** Who sends `kind`. Said once, by the module that writes it, when it starts. */
  handle(kind: string, sender: OutboxSender): void {
    this.senders.set(kind, sender);
  }

  /** A row, in the writer's transaction. Returns its id, for `send` once the transaction has committed. */
  async write(writer: OutboxWriter, kind: string, payload: Record<string, unknown>): Promise<string> {
    const now = this.clock.now();
    const row = await writer.outboxMessage.create({ data: { kind, payload: payload as Prisma.InputJsonObject, createdAt: now, dueAt: new Date(now.getTime() + API_FIRST_MS) }, select: { id: true } });
    return row.id;
  }

  /** Sends these rows now, after their transaction committed. Never throws: what fails is tried again by the worker. */
  async send(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      const now = this.clock.now();
      const rows = await this.claim(Prisma.sql`id = ANY(${[...ids]}::uuid[])`, now, ids.length);
      for (const row of rows) await this.run(row);
    } catch (error) {
      this.logger.warn({ event: OutboxEvent.sendFailed, ids, reason: failureCode(error) }, "Outbox rows could not be sent at once; the worker will");
    }
  }

  /** The worker's round: the rows that are due, each sent once. Returns how many it sent. */
  async drain(): Promise<number> {
    const now = this.clock.now();
    const rows = await this.claim(Prisma.sql`due_at <= ${now}`, now, BATCH);
    let sent = 0;
    for (const row of rows) if (await this.run(row)) sent += 1;
    return sent;
  }

  /** What staff see: the numbers, and the rows that stopped being tried. */
  async page(): Promise<OutboxPageDto> {
    const [waiting, failed, oldest, rows] = await Promise.all([
      this.prisma.outboxMessage.count({ where: { sentAt: null, failedAt: null } }),
      this.prisma.outboxMessage.count({ where: { failedAt: { not: null } } }),
      this.prisma.outboxMessage.findFirst({ where: { sentAt: null, failedAt: null }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      this.prisma.outboxMessage.findMany({ where: { failedAt: { not: null } }, orderBy: { failedAt: "desc" }, take: FAILED_SHOWN }),
    ]);
    return {
      numbers: { waiting, failed, oldestWaitingAt: oldest?.createdAt.toISOString() ?? null },
      failed: rows.map(
        (row): OutboxMessageDto => ({
          id: row.id,
          kind: row.kind,
          payload: row.payload as Record<string, unknown>,
          createdAt: row.createdAt.toISOString(),
          attempts: row.attempts,
          lastError: row.lastError,
          failedAt: row.failedAt?.toISOString() ?? null,
        }),
      ),
    };
  }

  /** Staff try a row that stopped again, from the start. Only a failed one: `outbox_not_failed` otherwise. */
  async retry(id: string, staffId: string): Promise<void> {
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.outboxMessage.updateMany({ where: { id, failedAt: { not: null } }, data: { failedAt: null, attempts: 0, lastError: null, dueAt: now } });
      if (count === 0) await this.refuse(tx, id);
      await this.audit.record({ actor: { type: "staff", id: staffId }, action: AuditAction.outboxRetried, target: { type: AuditTarget.outboxMessage, id }, before: { failed: true }, after: { failed: false } }, tx);
    });
    this.logger.info({ event: OutboxEvent.retried, id, staffId }, "Outbox row retried");
    await this.send([id]);
  }

  /** Staff give up on a row that stopped: it is deleted. Only a failed one: `outbox_not_failed` otherwise. */
  async discard(id: string, staffId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.outboxMessage.findUnique({ where: { id }, select: { kind: true, failedAt: true } });
      if (!row?.failedAt) await this.refuse(tx, id);
      await tx.outboxMessage.delete({ where: { id } });
      await this.audit.record({ actor: { type: "staff", id: staffId }, action: AuditAction.outboxDiscarded, target: { type: AuditTarget.outboxMessage, id }, before: { kind: row!.kind }, after: { discarded: true } }, tx);
    });
    this.logger.info({ event: OutboxEvent.discarded, id, staffId }, "Outbox row discarded");
  }

  private async refuse(tx: Prisma.TransactionClient, id: string): Promise<never> {
    const exists = await tx.outboxMessage.count({ where: { id } });
    if (!exists) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Outbox row not found");
    throw new AppException(ErrorCode.outbox_not_failed, HttpStatus.CONFLICT, "Only a row that stopped being tried can be retried or discarded");
  }

  /**
   * Takes rows to send in one statement, so two senders never take the same row: each is kept
   * from the others for a lease, and one whose sender dies is due again when it ends.
   */
  private claim(where: Prisma.Sql, now: Date, limit: number): Promise<Claimed[]> {
    const lease = new Date(now.getTime() + SENDING_LEASE_MS);
    return this.prisma.$queryRaw<Claimed[]>`
      UPDATE outbox_messages SET due_at = ${lease}
      WHERE id IN (
        SELECT id FROM outbox_messages
        WHERE sent_at IS NULL AND failed_at IS NULL AND ${where}
        ORDER BY due_at LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, kind, payload, attempts`;
  }

  /** One row sent, or its failure kept. True when it was sent. */
  private async run(row: Claimed): Promise<boolean> {
    const sender = this.senders.get(row.kind);
    try {
      if (!sender) {
        this.logger.error({ event: OutboxEvent.noSender, id: row.id, kind: row.kind }, "No sender for an outbox row's kind");
        throw new Error("no_sender");
      }
      await sender(row.payload);
      await this.prisma.outboxMessage.update({ where: { id: row.id }, data: { sentAt: this.clock.now(), lastError: null } });
      return true;
    } catch (error) {
      const attempts = row.attempts + 1;
      const code = sender ? failureCode(error) : "no_sender";
      const now = this.clock.now();
      const gaveUp = attempts >= MAX_ATTEMPTS;
      await this.prisma.outboxMessage.update({ where: { id: row.id }, data: { attempts, lastError: code, dueAt: new Date(now.getTime() + retryDelay(attempts)), failedAt: gaveUp ? now : null } });
      await this.counters.add(gaveUp ? "outbox_gave_up" : "outbox_send_failed");
      if (gaveUp) this.logger.error({ event: OutboxEvent.gaveUp, id: row.id, kind: row.kind, attempts, reason: code }, "An outbox row stopped being tried");
      else this.logger.warn({ event: OutboxEvent.sendFailed, id: row.id, kind: row.kind, attempts, reason: code }, "An outbox row could not be sent; it will be tried again");
      return false;
    }
  }
}
