import { Injectable } from "@nestjs/common";
import type { Limit } from "@orvia/content";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import type { LimitFeature } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { AccountGiftDto, AccountLimitsDto, CreditsDto, LimitValueDto, StorageUsageDto, UsageDto } from "./entitlements.dto";
import { EntitlementsEvent } from "./entitlements.events";
import { accountNotFound, limitReached, planRequired, storageFull } from "./errors";
import { allows, asBoughtAddOn, type CountedFeature, type ExtraFeature, LIMIT_FEATURES, type Limits, PAYING_STATUSES, parseLimit, parseLimits, type PlanSource, planSource, storageAllows, storageLimitBytes, trialRunning, usedMb, withAddOns, withOverrides } from "./limit-rules";

type Db = Prisma.TransactionClient | PrismaService;

/** An account's plan: where its limits come from, and the limits with staff overrides in place. */
export interface Plan {
  source: PlanSource;
  /** Null when the account has no plan. */
  limits: Limits | null;
  trialEndsAt: Date | null;
  overridden: Set<LimitFeature>;
  /** People and workspaces bought as add-ons, already in `limits`. */
  addOns: Record<CountedFeature, number>;
  /** People, workspaces and MB of storage staff gave, already in `limits`. Given credits are in the balance. */
  gifts: Record<ExtraFeature, number>;
}

/** The two credit balances as the apps show them. Monthly credits count only while there is a plan. */
export function toCreditsDto(balance: { monthly: number; packs: number; nextResetAt: Date | null } | null, plan: Plan): CreditsDto {
  const credits = plan.limits?.aiCredits ?? null;
  return {
    unlimited: credits?.unlimited ?? false,
    allowance: credits && !credits.unlimited ? credits.max : null,
    monthly: plan.source !== "none" ? (balance?.monthly ?? 0) : 0,
    packs: balance?.packs ?? 0,
    nextResetAt: plan.source !== "none" ? (balance?.nextResetAt ?? null) : null,
  };
}

/** Storage in bytes: what is used, and the plan's limit (none without a plan: nothing can be stored). */
export function toStorageUsage(plan: Plan, usedBytes: number): StorageUsageDto {
  const limit = plan.limits?.storageMb ?? null;
  return { usedBytes, limitBytes: limit ? storageLimitBytes(limit) : null, unlimited: limit?.unlimited ?? false };
}

export const toLimitValue = (limit: Limit): LimitValueDto => (limit.unlimited ? { unlimited: true, max: null } : { unlimited: false, max: limit.max });
export const fromLimitValue = (value: LimitValueDto): Limit => (value.unlimited ? { unlimited: true } : { unlimited: false, max: value.max ?? 0 });

/**
 * Answers what an account may add (trial-and-limits.md): a paying subscription's current period,
 * else the running trial, with staff overrides and add-ons in place. The one
 * place limits are checked. Always enforced.
 */
@Injectable()
export class Entitlements {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Entitlements.name);
  }

  async plan(accountId: string, db: Db = this.prisma): Promise<Plan> {
    const now = this.clock.now();
    const [subscription, trial, overrides, bought, given] = await Promise.all([
      db.subscription.findFirst({
        where: { accountId, status: { in: [...PAYING_STATUSES] } },
        select: { status: true, periods: { orderBy: { number: "desc" }, take: 1, select: { limits: true } } },
      }),
      db.accountTrial.findUnique({ where: { accountId }, select: { endsAt: true, replacedAt: true, limits: true } }),
      db.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true } }),
      db.accountAddOn.groupBy({ by: ["feature"], where: { accountId, removedAt: null, feature: { in: ["users", "workspaces"] } }, _sum: { quantity: true } }),
      db.accountGift.groupBy({ by: ["feature"], where: { accountId, revokedAt: null }, _sum: { quantity: true } }),
    ]);
    const gifts: Record<ExtraFeature, number> = { users: 0, workspaces: 0, storageMb: 0 };
    for (const row of given) if (row.feature !== "aiCredits") gifts[row.feature] = row._sum.quantity ?? 0;
    const addOns: Record<CountedFeature, number> = { users: 0, workspaces: 0 };
    for (const row of bought) if (row.feature === "users" || row.feature === "workspaces") addOns[row.feature] = row._sum.quantity ?? 0;
    const source = planSource(subscription?.status ?? null, trial, now);
    // With no plan, gifts still work (gifts.md, decided 2026-12-14): they are the account's whole
    // limit, on a base of nothing. Add-ons and overrides wait for a plan.
    const giftsOnly = source === "none" && given.length > 0;
    const base = source === "subscription" ? parseLimits(subscription?.periods[0]?.limits) : source === "trial" ? parseLimits(trial?.limits) : giftsOnly ? parseLimits(null) : null;
    const replaced: Partial<Limits> = {};
    for (const row of overrides) {
      const limit = parseLimit(row.limit);
      if (limit) replaced[row.feature] = limit;
    }
    return {
      source,
      // Overrides change a plan's limits; they never make a plan where there is none. Add-ons
      // (paid, for good) and gifts add on top of whatever the limit is, the override included.
      limits: !base ? null : giftsOnly ? withAddOns(base, gifts) : withAddOns(withOverrides(base, replaced), { users: addOns.users + gifts.users, workspaces: addOns.workspaces + gifts.workspaces, storageMb: gifts.storageMb }),
      trialEndsAt: source === "trial" && trial ? trial.endsAt : null,
      overridden: new Set(giftsOnly ? [] : (Object.keys(replaced) as LimitFeature[])),
      addOns,
      gifts,
    };
  }

  /** What one feature is limited to; null when the account has no plan. */
  async limitFor(accountId: string, feature: LimitFeature, db: Db = this.prisma): Promise<Limit | null> {
    return (await this.plan(accountId, db)).limits?.[feature] ?? null;
  }

  /**
   * Refuses adding one more of `feature` when it would pass the limit, or when the account has no
   * plan. Call it inside the transaction that adds: it locks the account row, so two requests at
   * once cannot both take the last place.
   */
  /**
   * Refuses work while the account has no plan (`plan_required`): the account stays read-only
   * (trial-and-limits.md, With no plan). Every endpoint that does work calls it; AI work is refused
   * by Credits.hold as well.
   */
  async assertPlan(accountId: string): Promise<void> {
    const plan = await this.plan(accountId);
    if (plan.limits) return;
    this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "work", reason: "plan_required" }, "Refused: no plan");
    await this.counters.add("plan_required_refused");
    throw planRequired();
  }

  async check(tx: Prisma.TransactionClient, accountId: string, feature: CountedFeature): Promise<void> {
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

  /** Bytes the account's files take: its workspaces' running totals added up. */
  async storageBytes(accountId: string, db: Db = this.prisma): Promise<number> {
    const { _sum } = await db.workspace.aggregate({ where: { accountId }, _sum: { storageBytes: true } });
    return Number(_sum.storageBytes ?? 0n);
  }

  /** The account's storage as the apps show it. */
  async storage(accountId: string, db: Db = this.prisma): Promise<StorageUsageDto> {
    const [plan, usedBytes] = await Promise.all([this.plan(accountId, db), this.storageBytes(accountId, db)]);
    return toStorageUsage(plan, usedBytes);
  }

  /**
   * Refuses storing `bytes` more when they would pass the storage limit (`storage_full`), or when
   * the account has no plan. Call it inside the transaction that adds the file's row and its bytes:
   * it locks the account row, so two uploads at once cannot both take the last space.
   */
  async checkStorage(tx: Prisma.TransactionClient, accountId: string, bytes: number): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const plan = await this.plan(accountId, tx);
    if (!plan.limits) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "storageMb", reason: "plan_required" }, "Refused: no plan");
      await this.counters.add("plan_required_refused");
      throw planRequired();
    }
    const usedBytes = await this.storageBytes(accountId, tx);
    if (!storageAllows(plan.limits.storageMb, usedBytes, bytes)) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "storageMb", reason: "storage_full", usedBytes, bytes }, "Refused: storage full");
      await this.counters.add("limit_refused_storage");
      throw storageFull(storageLimitBytes(plan.limits.storageMb) ?? 0, usedBytes);
    }
  }

  async usage(accountId: string, db: Db = this.prisma): Promise<UsageDto> {
    const [plan, users, workspaces, balance, storageBytes] = await Promise.all([
      this.plan(accountId, db),
      this.count(db, accountId, "users"),
      this.count(db, accountId, "workspaces"),
      db.creditBalance.findUnique({ where: { accountId }, select: { monthly: true, packs: true, nextResetAt: true } }),
      this.storageBytes(accountId, db),
    ]);
    const used: Record<LimitFeature, number | null> = { users, workspaces, aiCredits: null, storageMb: usedMb(storageBytes) };
    return {
      plan: plan.source,
      trialEndsAt: plan.trialEndsAt,
      features: LIMIT_FEATURES.map((feature) => ({
        feature,
        limit: plan.limits ? toLimitValue(plan.limits[feature]) : null,
        used: used[feature],
        overridden: plan.overridden.has(feature),
        addOns: feature === "users" || feature === "workspaces" ? plan.addOns[feature] : 0,
        gifts: feature === "aiCredits" ? 0 : plan.gifts[feature],
      })),
      gifts: (await db.accountGift.findMany({ where: { accountId, revokedAt: null }, orderBy: { givenAt: "desc" }, take: 50, select: { id: true, feature: true, quantity: true, message: true, givenAt: true } })) satisfies UsageDto["gifts"],
      credits: toCreditsDto(balance, plan),
      storage: toStorageUsage(plan, storageBytes),
    };
  }

  /** Staff's view of one account: its trial, usage and overrides. */
  async forStaff(accountId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const [trial, usage, overrides, addOns, gifts] = await Promise.all([
      this.prisma.accountTrial.findUnique({ where: { accountId }, select: { startsAt: true, endsAt: true, days: true, replacedAt: true } }),
      this.usage(accountId),
      this.prisma.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true, reason: true, setAt: true, setById: true } }),
      this.prisma.accountAddOn.findMany({ where: { accountId }, orderBy: { boughtAt: "desc" }, select: { id: true, feature: true, quantity: true, credits: true, paymentId: true, boughtAt: true, removedAt: true } }),
      this.prisma.accountGift.findMany({ where: { accountId }, orderBy: { givenAt: "desc" } }),
    ]);
    const staffIds = [...new Set([...overrides.map((o) => o.setById), ...gifts.flatMap((g) => (g.revokedById ? [g.givenById, g.revokedById] : [g.givenById]))])];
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
      addOns: addOns.map(asBoughtAddOn),
      gifts: gifts.map(
        (g): AccountGiftDto => ({
          id: g.id,
          feature: g.feature,
          quantity: g.quantity,
          reason: g.reason,
          message: g.message,
          givenAt: g.givenAt,
          givenByName: nameOf.get(g.givenById) ?? null,
          revokedAt: g.revokedAt,
          revokedByName: g.revokedById ? (nameOf.get(g.revokedById) ?? null) : null,
          revokeReason: g.revokeReason,
          takenBack: g.takenBack,
        }),
      ),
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
