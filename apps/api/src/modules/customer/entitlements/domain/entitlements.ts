import { Injectable } from "@nestjs/common";
import type { Limit } from "@orvia/content";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "../../../../generated/prisma/client";
import type { LimitFeature } from "../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { DailyCounters } from "../../../../infra/metrics/daily-counters";
import { FeatureFlags } from "../../../admin/flags/flags.module";
import type { AccountLimitsDto, LimitValueDto, UsageDto } from "./entitlements.dto";
import { EntitlementsEvent } from "./entitlements.events";
import { accountNotFound, limitReached, planRequired } from "./errors";
import { allows, type CountedFeature, LIMIT_FEATURES, type Limits, PAYING_STATUSES, parseLimit, parseLimits, type PlanSource, planSource, trialRunning, withOverrides } from "./limit-rules";

type Db = Prisma.TransactionClient | PrismaService;

/** An account's plan: where its limits come from, and the limits with staff overrides in place. */
export interface Plan {
  source: PlanSource;
  /** Null when the account has no plan. */
  limits: Limits | null;
  trialEndsAt: Date | null;
  overridden: Set<LimitFeature>;
}

export const toLimitValue = (limit: Limit): LimitValueDto => (limit.unlimited ? { unlimited: true, max: null } : { unlimited: false, max: limit.max });
export const fromLimitValue = (value: LimitValueDto): Limit => (value.unlimited ? { unlimited: true } : { unlimited: false, max: value.max ?? 0 });

/**
 * Answers what an account may add (trial-and-limits.md): a paying subscription's current period,
 * else the running trial, with staff overrides in place. The one place limits are checked.
 */
@Injectable()
export class Entitlements {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Entitlements.name);
  }

  async plan(accountId: string, db: Db = this.prisma): Promise<Plan> {
    const now = this.clock.now();
    const [subscription, trial, overrides] = await Promise.all([
      db.subscription.findFirst({
        where: { accountId, status: { in: [...PAYING_STATUSES] } },
        select: { status: true, periods: { orderBy: { number: "desc" }, take: 1, select: { limits: true } } },
      }),
      db.accountTrial.findUnique({ where: { accountId }, select: { endsAt: true, replacedAt: true, limits: true } }),
      db.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true } }),
    ]);
    const source = planSource(subscription?.status ?? null, trial, now);
    const base = source === "subscription" ? parseLimits(subscription?.periods[0]?.limits) : source === "trial" ? parseLimits(trial?.limits) : null;
    const replaced: Partial<Limits> = {};
    for (const row of overrides) {
      const limit = parseLimit(row.limit);
      if (limit) replaced[row.feature] = limit;
    }
    return {
      source,
      // Overrides change a plan's limits; they never make a plan where there is none.
      limits: base ? withOverrides(base, replaced) : null,
      trialEndsAt: source === "trial" && trial ? trial.endsAt : null,
      overridden: new Set(Object.keys(replaced) as LimitFeature[]),
    };
  }

  /** What one feature is limited to; null when the account has no plan. */
  async limitFor(accountId: string, feature: LimitFeature, db: Db = this.prisma): Promise<Limit | null> {
    return (await this.plan(accountId, db)).limits?.[feature] ?? null;
  }

  /**
   * Refuses adding one more of `feature` when it would pass the limit, or when the account has no
   * plan. Call it inside the transaction that adds: it locks the account row, so two requests at
   * once cannot both take the last place. Does nothing while the flag `plan_limits` is off.
   */
  async check(tx: Prisma.TransactionClient, accountId: string, feature: CountedFeature): Promise<void> {
    if (!(await this.flags.isEnabled("plan_limits"))) return;
    await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const plan = await this.plan(accountId, tx);
    if (!plan.limits) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature, reason: "plan_required" }, "Refused: no plan");
      await this.counters.add("plan_required_refused");
      throw planRequired();
    }
    const limit = plan.limits[feature];
    const used = await this.count(tx, accountId, feature);
    if (!allows(limit, used)) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature, reason: "limit_reached", used }, "Refused: plan limit reached");
      await this.counters.add(feature === "users" ? "limit_refused_users" : "limit_refused_workspaces");
      throw limitReached(feature, limit.unlimited ? 0 : limit.max);
    }
  }

  async usage(accountId: string, db: Db = this.prisma): Promise<UsageDto> {
    const [plan, enforced, users, workspaces] = await Promise.all([
      this.plan(accountId, db),
      this.flags.isEnabled("plan_limits"),
      this.count(db, accountId, "users"),
      this.count(db, accountId, "workspaces"),
    ]);
    const used: Record<LimitFeature, number | null> = { users, workspaces, aiCredits: null };
    return {
      plan: plan.source,
      trialEndsAt: plan.trialEndsAt,
      enforced,
      features: LIMIT_FEATURES.map((feature) => ({
        feature,
        limit: plan.limits ? toLimitValue(plan.limits[feature]) : null,
        used: used[feature],
        overridden: plan.overridden.has(feature),
      })),
    };
  }

  /** Staff's view of one account: its trial, usage and overrides. */
  async forStaff(accountId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const [trial, usage, overrides] = await Promise.all([
      this.prisma.accountTrial.findUnique({ where: { accountId }, select: { startsAt: true, endsAt: true, days: true, replacedAt: true } }),
      this.usage(accountId),
      this.prisma.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true, reason: true, setAt: true, setById: true } }),
    ]);
    const staffIds = [...new Set(overrides.map((o) => o.setById))];
    const staff = staffIds.length ? await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } }) : [];
    const nameOf = new Map(staff.map((s) => [s.id, s.displayName]));
    const order = (feature: LimitFeature) => LIMIT_FEATURES.indexOf(feature);
    return {
      trial,
      usage,
      overrides: overrides
        .flatMap((o) => {
          const limit = parseLimit(o.limit);
          return limit ? [{ feature: o.feature, limit: toLimitValue(limit), reason: o.reason, setAt: o.setAt, setByName: nameOf.get(o.setById) ?? null }] : [];
        })
        .sort((a, b) => order(a.feature) - order(b.feature)),
    };
  }

  async setOverride(accountId: string, feature: LimitFeature, value: LimitValueDto, reason: string, actorId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const limit = fromLimitValue(value);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.accountLimitOverride.findUnique({ where: { accountId_feature: { accountId, feature } }, select: { limit: true } });
      const data = { limit: limit as Prisma.InputJsonValue, reason: reason.trim(), setById: actorId, setAt: this.clock.now() };
      await tx.accountLimitOverride.upsert({ where: { accountId_feature: { accountId, feature } }, create: { accountId, feature, ...data }, update: data });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.accountLimitOverrideSet,
          target: { type: AuditTarget.account, id: accountId },
          before: { feature, limit: before ? describe(parseLimit(before.limit)) : null },
          after: { feature, limit: describe(limit), reason: reason.trim() },
        },
        tx,
      );
    });
    this.logger.info({ event: EntitlementsEvent.overrideSet, accountId, feature, actorId }, "Limit override set");
    return this.forStaff(accountId);
  }

  async clearOverride(accountId: string, feature: LimitFeature, reason: string, actorId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.accountLimitOverride.findUnique({ where: { accountId_feature: { accountId, feature } }, select: { limit: true } });
      if (!before) return;
      await tx.accountLimitOverride.delete({ where: { accountId_feature: { accountId, feature } } });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.accountLimitOverrideCleared,
          target: { type: AuditTarget.account, id: accountId },
          before: { feature, limit: describe(parseLimit(before.limit)) },
          after: { feature, limit: null, reason: reason.trim() },
        },
        tx,
      );
    });
    this.logger.info({ event: EntitlementsEvent.overrideCleared, accountId, feature, actorId }, "Limit override cleared");
    return this.forStaff(accountId);
  }

  /** Members plus invites still waiting; or workspaces. */
  private async count(db: Db, accountId: string, feature: CountedFeature): Promise<number> {
    if (feature === "workspaces") return db.workspace.count({ where: { accountId } });
    const [members, invites] = await Promise.all([db.accountMember.count({ where: { accountId } }), db.invite.count({ where: { accountId, expiresAt: { gt: this.clock.now() } } })]);
    return members + invites;
  }

  private async assertAccount(accountId: string): Promise<void> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw accountNotFound();
  }
}

/** A limit as one audit value: "unlimited" or the number. */
const describe = (limit: Limit | null): string | number | null => (limit === null ? null : limit.unlimited ? "unlimited" : limit.max);

export { trialRunning };
