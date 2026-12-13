import { InjectQueue } from "@nestjs/bullmq";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { Prisma, RetentionRun } from "../../../../generated/prisma/client";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { RetentionEvent } from "../../../../infra/retention/retention.events";
import { isScheduled, type RegisteredRule, RETENTION_RULES } from "../../../../infra/retention/retention-rule";
import { type RunOptions, RetentionRunner } from "../../../../infra/retention/retention-runner";
import { FeatureFlags } from "../../flags/flags.module";

/** The queue of the daily run. The worker processes it; the API reads its schedule. */
export const RETENTION_DAILY_QUEUE = "retention.daily";
export const RETENTION_DAILY_SCHEDULER = "daily";

export interface RuleState {
  rule: RegisteredRule;
  lastRun: RetentionRun | null;
  lastDryRun: RetentionRun | null;
}

export interface DailySummary {
  paused: boolean;
  rules: number;
  ok: number;
  failed: number;
  locked: number;
  /** Rules that stopped at their time budget with rows left. */
  moreLeft: number;
  rowsDeleted: number;
  rowsAnonymised: number;
}

/** A run repeated until nothing is left (after a backup restore). */
export interface CatchUpSummary extends DailySummary {
  passes: number;
  /** False when it stopped early: paused, a rule failed or was locked, or a pass removed nothing. */
  done: boolean;
}

type Limits = Pick<RunOptions, "batchSize" | "budgetMs">;

/**
 * What the admin sees and does with retention (docs/features/data-retention.md), and the daily
 * run. The rules come from the registry; applying one is the runner's job.
 */
@Injectable()
export class Retention {
  constructor(
    @Inject(RETENTION_RULES) private readonly rules: readonly RegisteredRule[],
    private readonly runner: RetentionRunner,
    private readonly flags: FeatureFlags,
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger,
    @InjectQueue(RETENTION_DAILY_QUEUE) private readonly queue: Queue,
  ) {
    this.logger.setContext(Retention.name);
  }

  /** Every rule in registry order, each with its last live run and its last dry run. */
  async overview(): Promise<{ paused: boolean; nextRunAt: Date | null; rules: RuleState[] }> {
    const latest = await this.prisma.retentionRun.findMany({ distinct: ["ruleId", "mode"], orderBy: [{ startedAt: "desc" }, { id: "desc" }] });
    const last = (ruleId: string, mode: RetentionRun["mode"]) => latest.find((run) => run.ruleId === ruleId && run.mode === mode) ?? null;
    return {
      paused: await this.flags.isEnabled("retention_paused"),
      nextRunAt: await this.nextRunAt(),
      rules: this.rules.map((rule) => ({ rule, lastRun: last(rule.id, "live"), lastDryRun: last(rule.id, "dry") })),
    };
  }

  /** Runs, newest first. `after` is the last run of the previous page. */
  async runs(filter: { ruleId?: string; after?: { at: Date; id: string }; limit: number }): Promise<RetentionRun[]> {
    const where: Prisma.RetentionRunWhereInput = {
      ruleId: filter.ruleId,
      ...(filter.after ? { OR: [{ startedAt: { lt: filter.after.at } }, { startedAt: filter.after.at, id: { lt: filter.after.id } }] } : {}),
    };
    return this.prisma.retentionRun.findMany({ where, orderBy: [{ startedAt: "desc" }, { id: "desc" }], take: filter.limit });
  }

  /** Counts what a live run of the rule would touch, now. Works while retention is paused: it changes nothing. */
  async dryRun(ruleId: string, staffId: string): Promise<RetentionRun> {
    const rule = this.rules.find((entry) => entry.id === ruleId);
    if (!rule) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Unknown retention rule");
    if (!isScheduled(rule)) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "This rule is not one the runner applies");
    const run = await this.runner.run(rule, { mode: "dry", requestedById: staffId });
    if (run === "locked") throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "This rule is running now");
    return run;
  }

  /** The daily run: every scheduled rule in registry order. One rule failing does not stop the others. */
  async runDaily(limits: Limits = {}): Promise<DailySummary> {
    const scheduled = this.rules.filter(isScheduled);
    const summary: DailySummary = { paused: false, rules: scheduled.length, ok: 0, failed: 0, locked: 0, moreLeft: 0, rowsDeleted: 0, rowsAnonymised: 0 };

    if (await this.flags.isEnabled("retention_paused")) {
      for (const rule of scheduled) await this.runner.recordPaused(rule);
      this.logger.warn({ event: RetentionEvent.paused, rules: scheduled.length }, "Retention paused by flag");
      return { ...summary, paused: true };
    }

    for (const rule of scheduled) {
      const run = await this.runner.run(rule, { ...limits, mode: "live" });
      if (run === "locked") summary.locked++;
      else if (run.status === "failed") summary.failed++;
      else {
        summary.ok++;
        if (run.moreLeft) summary.moreLeft++;
        summary.rowsDeleted += run.rowsDeleted;
        summary.rowsAnonymised += run.rowsAnonymised;
      }
    }
    this.logger.info({ event: RetentionEvent.dailyRan, ...summary }, "Retention daily run finished");
    return summary;
  }

  /**
   * The daily run, repeated until no rule has rows left: after a backup restore, before the app
   * opens, so what was deleted since the backup is deleted again (scripts/retention-run.ts).
   */
  async runUntilDone(limits: Limits = {}, maxPasses = 50): Promise<CatchUpSummary> {
    const total: CatchUpSummary = { paused: false, rules: 0, ok: 0, failed: 0, locked: 0, moreLeft: 0, rowsDeleted: 0, rowsAnonymised: 0, passes: 0, done: false };
    while (total.passes < maxPasses) {
      const pass = await this.runDaily(limits);
      total.passes++;
      total.rowsDeleted += pass.rowsDeleted;
      total.rowsAnonymised += pass.rowsAnonymised;
      Object.assign(total, { paused: pass.paused, rules: pass.rules, ok: pass.ok, failed: pass.failed, locked: pass.locked, moreLeft: pass.moreLeft });
      const stuck = pass.moreLeft > 0 && pass.rowsDeleted + pass.rowsAnonymised === 0;
      if (pass.paused || pass.failed > 0 || pass.locked > 0 || stuck) break;
      if (pass.moreLeft === 0) return { ...total, done: true };
    }
    return total;
  }

  /** What each scheduled rule would remove now, changing nothing. */
  async countAll(): Promise<{ ruleId: string; rows: number | null }[]> {
    const counts: { ruleId: string; rows: number | null }[] = [];
    for (const rule of this.rules.filter(isScheduled)) {
      const run = await this.runner.run(rule, { mode: "dry" });
      counts.push({ ruleId: rule.id, rows: run === "locked" || run.status === "failed" ? null : run.rowsDeleted + run.rowsAnonymised });
    }
    return counts;
  }

  /** From the job scheduler; null until a worker has started once, or when Redis cannot say. */
  private async nextRunAt(): Promise<Date | null> {
    try {
      const scheduler = await this.queue.getJobScheduler(RETENTION_DAILY_SCHEDULER);
      return scheduler?.next ? new Date(scheduler.next) : null;
    } catch {
      return null;
    }
  }
}
