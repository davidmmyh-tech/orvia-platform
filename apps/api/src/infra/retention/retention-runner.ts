import { randomUUID } from "node:crypto";
import { Inject, Injectable, type Type } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { Prisma, type RetentionRun } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { RetentionEvent } from "./retention.events";
import { isScheduled, type RegisteredRule, type RuleCounts } from "./retention-rule";

/** Rows per batch: small enough that no statement holds locks for long. */
export const RETENTION_BATCH_SIZE = 500;
/** The most one rule may take in one run. Past it the run stops and the next day's run continues. */
export const RETENTION_BUDGET_MS = 10 * 60 * 1000;
/** Stored when a rule fails for a reason with no code of its own. Never the error text. */
export const RETENTION_FAILED_CODE = "retention_rule_failed";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Deletes the lock only if this run still holds it. */
const RELEASE_LOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0';

export interface RunOptions {
  mode: "live" | "dry";
  /** The staff member who asked, from the admin. Null: the daily run. */
  requestedById?: string | null;
  batchSize?: number;
  budgetMs?: number;
}

/** What the runner needs of a model's Prisma delegate. */
interface Delegate {
  count(args: { where: object }): Promise<number>;
  findMany(args: { where: object; select: { id: true }; orderBy: { id: "asc" }; take: number }): Promise<{ id: string }[]>;
  deleteMany(args: { where: object }): Promise<{ count: number }>;
  updateMany(args: { where: object; data: object }): Promise<{ count: number }>;
}

/**
 * Applies one retention rule (docs/features/data-retention.md, "The runner"): in batches, inside a
 * time budget, one run at a time per rule, and safe to run twice. A dry run counts what a live run
 * would touch and changes nothing. Every run leaves a RetentionRun row, a log line and, when live
 * or asked for by staff, an audit event: counts only, never row content.
 */
@Injectable()
export class RetentionRunner {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
    private readonly moduleRef: ModuleRef,
  ) {
    this.logger.setContext(RetentionRunner.name);
  }

  /** Runs the rule. Returns `locked` when another run of the same rule is going. A failure is recorded, not thrown. */
  async run(rule: RegisteredRule, options: RunOptions): Promise<RetentionRun | "locked"> {
    if (!isScheduled(rule)) throw new Error(`Retention rule ${rule.id} is not one the runner applies`);
    const budgetMs = options.budgetMs ?? RETENTION_BUDGET_MS;
    const lockKey = `retention:lock:${rule.id}`;
    const token = randomUUID();
    if ((await this.redis.set(lockKey, token, "PX", budgetMs + 60_000, "NX")) !== "OK") {
      this.logger.warn({ event: RetentionEvent.skippedLocked, ruleId: rule.id, mode: options.mode }, "Retention rule already running");
      return "locked";
    }

    const startedAt = this.clock.now();
    const began = performance.now();
    let counts: RuleCounts = { rowsDeleted: 0, rowsAnonymised: 0 };
    let errorCode: string | null = null;
    try {
      counts = await this.apply(rule, options.mode, startedAt, options.batchSize ?? RETENTION_BATCH_SIZE, () => performance.now() - began >= budgetMs);
    } catch (err) {
      errorCode = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : RETENTION_FAILED_CODE;
      this.logger.error({ event: RetentionEvent.failed, ruleId: rule.id, mode: options.mode, errorCode, err }, "Retention rule failed");
    } finally {
      await this.redis.eval(RELEASE_LOCK, 1, lockKey, token).catch(() => undefined);
    }

    const run = await this.record(rule, {
      mode: options.mode,
      status: errorCode ? "failed" : "ok",
      startedAt,
      rowsDeleted: counts.rowsDeleted,
      rowsAnonymised: counts.rowsAnonymised,
      moreLeft: counts.moreLeft ?? false,
      errorCode,
      requestedById: options.requestedById ?? null,
    });
    if (!errorCode) {
      this.logger.info(
        { event: RetentionEvent.ran, ruleId: rule.id, mode: run.mode, status: run.status, rowsDeleted: run.rowsDeleted, rowsAnonymised: run.rowsAnonymised, moreLeft: run.moreLeft, durationMs: Math.round(performance.now() - began) },
        "Retention rule ran",
      );
    }
    return run;
  }

  /** The record that a rule did not run because `retention_paused` is on. */
  async recordPaused(rule: RegisteredRule): Promise<RetentionRun> {
    return this.record(rule, { mode: "live", status: "paused", startedAt: this.clock.now(), rowsDeleted: 0, rowsAnonymised: 0, moreLeft: false, errorCode: null, requestedById: null });
  }

  private async record(rule: RegisteredRule, data: Omit<Prisma.RetentionRunUncheckedCreateInput, "ruleId" | "finishedAt">): Promise<RetentionRun> {
    return this.prisma.$transaction(async (tx) => {
      const run = await tx.retentionRun.create({ data: { ...data, ruleId: rule.id, finishedAt: this.clock.now() } });
      // A dry run by the daily job does not exist, and a paused run changed nothing: neither is audited.
      const action = run.status === "paused" ? null : run.mode === "live" ? AuditAction.retentionRan : run.requestedById ? AuditAction.retentionDryRunRequested : null;
      if (action) {
        await this.audit.record(
          {
            actor: staffActor(run.requestedById),
            action,
            target: { type: AuditTarget.retentionRule, id: rule.id },
            after: { runId: run.id, status: run.status, rowsDeleted: run.rowsDeleted, rowsAnonymised: run.rowsAnonymised },
          },
          tx,
        );
      }
      return run;
    });
  }

  private async apply(rule: RegisteredRule, mode: "live" | "dry", now: Date, batchSize: number, outOfTime: () => boolean): Promise<RuleCounts> {
    const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
    switch (rule.kind) {
      case "expire":
        return this.remove(rule.model, { [rule.field]: { lte: now } }, mode, batchSize, outOfTime);
      case "age":
        return this.remove(rule.model, { ...rule.where, [rule.field]: { lte: before(rule.days) } }, mode, batchSize, outOfTime);
      case "anonymise": {
        if (rule.trigger.type !== "age") break;
        const empty = (field: string) => (this.isJson(rule.model, field) ? Prisma.DbNull : null);
        // Rows already cleared are not matched, so a second run counts nothing.
        const where = { [rule.trigger.field]: { lte: before(rule.trigger.days) }, OR: rule.fields.map((field) => ({ [field]: { not: empty(field) } })) };
        return this.batches(rule.model, where, mode, batchSize, outOfTime, Object.fromEntries(rule.fields.map((field) => [field, empty(field)])));
      }
      case "custom":
        return rule.run({ prisma: this.prisma, now, mode, outOfTime, get: <T>(service: Type<T>) => this.moduleRef.get(service, { strict: false }) });
    }
    throw new Error(`Retention rule ${rule.id} is not one the runner applies`);
  }

  private remove(model: string, where: object, mode: "live" | "dry", batchSize: number, outOfTime: () => boolean): Promise<RuleCounts> {
    return this.batches(model, where, mode, batchSize, outOfTime, null);
  }

  /**
   * The rows matching `where`, a batch at a time in id order, until none are left or the budget is
   * used. `clear` null deletes them; otherwise it is the data that empties their fields. A dry run
   * counts the same `where` and changes nothing.
   */
  private async batches(model: string, where: object, mode: "live" | "dry", batchSize: number, outOfTime: () => boolean, clear: object | null): Promise<RuleCounts> {
    const delegate = this.delegate(model);
    const counted = (count: number): RuleCounts => (clear ? { rowsDeleted: 0, rowsAnonymised: count } : { rowsDeleted: count, rowsAnonymised: 0 });
    if (mode === "dry") return counted(await delegate.count({ where }));

    let done = 0;
    let moreLeft = false;
    for (;;) {
      const rows = await delegate.findMany({ where, select: { id: true }, orderBy: { id: "asc" }, take: batchSize });
      if (rows.length === 0) break;
      const ids = { id: { in: rows.map((row) => row.id) } };
      done += (clear ? await delegate.updateMany({ where: ids, data: clear }) : await delegate.deleteMany({ where: ids })).count;
      if (rows.length < batchSize) break;
      if (outOfTime()) {
        moreLeft = (await delegate.count({ where })) > 0;
        break;
      }
    }
    return { ...counted(done), moreLeft };
  }

  private delegate(model: string): Delegate {
    const name = model.charAt(0).toLowerCase() + model.slice(1);
    const delegate = (this.prisma as unknown as Record<string, Delegate | undefined>)[name];
    if (!delegate) throw new Error(`No Prisma model ${model}`);
    return delegate;
  }

  /** A Json column is emptied with the database's NULL, not JavaScript's. */
  private isJson(model: string, field: string): boolean {
    const models = (this.prisma as unknown as { _runtimeDataModel: { models: Record<string, { fields: { name: string; type: string }[] }> } })._runtimeDataModel.models;
    return models[model]?.fields.find((entry) => entry.name === field)?.type === "Json";
  }
}
