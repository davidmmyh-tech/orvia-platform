import { Injectable } from "@nestjs/common";
import type { Limit } from "@orvistra/content";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import type { LimitFeature } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { AccountGiftDto, AccountLimitsDto, CreditsDto, LimitValueDto, StorageUsageDto, UsageDto } from "./entitlements.dto";
import { creditsLow } from "./credit-rules";
import { EntitlementsEvent } from "./entitlements.events";
import { accountNotFound, featureNotInPlan, limitReached, planRequired, storageFull, websiteNotPaid } from "./errors";
import { allows, asBoughtAddOn, BYTES_PER_MB, type CountedFeature, DEFAULT_BASE_STORAGE_MB, STORAGE_SETTING_ID, type ExtraFeature, GIFT_FEATURES, isPlanFeature, LIMIT_FEATURES, type Limits, type PlanFeature, PAYING_STATUSES, parseLimit, parseLimits, type PlanSource, planSource, storageAllows, storageLimitBytes, usedMb, withAddOns, withExtraCredits, withOverrides, withoutPlan } from "./limit-rules";

type Db = Prisma.TransactionClient | PrismaService;

/** An account's plan: where its limits come from, and the limits with staff overrides in place. */
export interface Plan {
  source: PlanSource;
  /** With no plan (the free account): the owner alone and one workspace, or the people its last paid period stated; no monthly credits, no storage but the base and what was given. */
  limits: Limits;
  overridden: Set<PlanFeature>;
  /** What was paid for on top of the plan, already in `limits`: people bought as add-ons, and workspace slots (`slots.workspaces`). */
  addOns: Record<CountedFeature, number>;
  /** Paid slots that count now (billing/renewing-lines.md): one more workspace each, or one workspace's website. */
  slots: Record<"workspaces" | "websites", number>;
  /** Extra monthly credits paid for with the plan (billing/renewing-lines.md), already in `limits.aiCredits` unless it is unlimited. */
  extraCredits: number;
  /** Websites the plan's current period covers with no slot. 0 with no plan. */
  websitesCovered: number;
  /** Whether the plan lets the account go live on social (connect accounts, post): the paid period's say, never with no plan. */
  includesMarketing: boolean;
  /** Whether a store may open at the merchant's own domain (sites/own-domains.md): the paid period's say, never with no plan. */
  includesOwnDomain: boolean;
  /** People, workspaces and MB of storage staff gave, already in `limits`. Given credits are in the balance. */
  gifts: Record<ExtraFeature, number>;
  /** MB every account has, plan or not (a staff setting), already in `limits`. */
  baseStorageMb: number;
}

/** The two credit balances as the apps show them. Monthly credits count only while there is a plan. */
export function toCreditsDto(balance: { monthly: number; packs: number; nextResetAt: Date | null } | null, plan: Plan): CreditsDto {
  const credits = plan.limits.aiCredits;
  const allowance = credits.unlimited ? null : credits.max;
  const left = { monthly: plan.source !== "none" ? (balance?.monthly ?? 0) : 0, packs: balance?.packs ?? 0 };
  return {
    unlimited: credits.unlimited,
    allowance,
    ...left,
    low: creditsLow(left, allowance),
    nextResetAt: plan.source !== "none" ? (balance?.nextResetAt ?? null) : null,
  };
}

/** Storage in bytes: what is used, and the limit (with no plan: only what was given). */
export function toStorageUsage(plan: Plan, usedBytes: number): StorageUsageDto {
  const limit = plan.limits.storageMb;
  return { usedBytes, limitBytes: storageLimitBytes(limit), unlimited: limit.unlimited, baseBytes: plan.baseStorageMb * BYTES_PER_MB };
}

export const toLimitValue = (limit: Limit): LimitValueDto => (limit.unlimited ? { unlimited: true, max: null } : { unlimited: false, max: limit.max });
export const fromLimitValue = (value: LimitValueDto): Limit => (value.unlimited ? { unlimited: true } : { unlimited: false, max: value.max ?? 0 });

/** What the plan says about one workspace's website. */
export interface WorkspaceWebsite {
  accountId: string;
  source: PlanSource;
  locked: boolean;
  /** Switched on by the owner: it uses one of the account's website places. */
  on: boolean;
  /** Given by staff: it uses none. */
  given: boolean;
  /** The workspace's store may be public. */
  has: boolean;
  /** The plan lets it open at the merchant's own domain (sites/own-domains.md). */
  ownDomain: boolean;
}

/**
 * Answers what an account may add (free-account.md): a paying subscription's current period, else
 * the free account's limits, with staff overrides, add-ons and gifts in place. The one place limits
 * are checked. Always enforced.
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
    const [subscription, overrides, bought, given, storageSetting] = await Promise.all([
      db.subscription.findFirst({
        where: { accountId, status: { in: [...PAYING_STATUSES] } },
        select: { status: true, periods: { orderBy: { number: "desc" }, take: 1, select: { limits: true, websitesCovered: true, includesMarketing: true, includesOwnDomain: true } }, lines: { where: { endedAt: null }, select: { feature: true, credits: true } } },
      }),
      db.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true } }),
      // People only: a workspace bought once (before 2026-12-18) is history and no longer counts.
      db.accountAddOn.groupBy({ by: ["feature"], where: { accountId, removedAt: null, feature: "users" }, _sum: { quantity: true } }),
      db.accountGift.groupBy({ by: ["feature"], where: { accountId, revokedAt: null }, _sum: { quantity: true } }),
      db.storageSetting.findUnique({ where: { id: STORAGE_SETTING_ID }, select: { baseStorageMb: true } }),
    ]);
    const baseStorageMb = storageSetting?.baseStorageMb ?? DEFAULT_BASE_STORAGE_MB;
    const gifts: Record<ExtraFeature, number> = { users: 0, workspaces: 0, storageMb: 0 };
    // Credits are a balance and designs a count to spend (sites/custom-designs.md): neither raises a limit.
    for (const row of given) if (row.feature !== "aiCredits" && row.feature !== "customDesigns") gifts[row.feature] = row._sum.quantity ?? 0;
    const source = planSource(subscription?.status ?? null);
    // Slots count while their subscription pays; they end with it (billing/renewing-lines.md).
    const slots = { workspaces: 0, websites: 0 };
    let extraCredits = 0;
    if (source === "subscription") {
      for (const line of subscription?.lines ?? []) {
        if (line.feature === "aiCredits") extraCredits += line.credits ?? 0;
        else slots[line.feature] += 1;
      }
    }
    const addOns: Record<CountedFeature, number> = { users: 0, workspaces: slots.workspaces };
    for (const row of bought) if (row.feature === "users") addOns.users = row._sum.quantity ?? 0;
    // With no plan: the free account (decided 2026-12-21), or people as the last paid period stated
    // them (decided 2026-12-15). One workspace stays in use (decided 2026-12-18). Monthly credits
    // and the plan's storage are gone, and their overrides wait.
    const base = source === "subscription" ? parseLimits(subscription?.periods[0]?.limits) : withoutPlan(await this.lastPaid(accountId, db));
    const replaced: Partial<Limits> = {};
    for (const row of overrides) {
      const limit = parseLimit(row.limit);
      // Only a plan's limits are overridden; staff never set one for free designs.
      if (row.feature === "customDesigns") continue;
      if (limit && (source !== "none" || row.feature === "users" || row.feature === "workspaces")) replaced[row.feature] = limit;
    }
    return {
      source,
      // Add-ons (paid, for good) and gifts add on top of whatever the limit is, the override included.
      // So does the base storage every account has, plan or not, and the extra monthly credits: one
      // allowance, so the monthly reset, its rollover and its cap treat them as the package's own.
      limits: withExtraCredits(withAddOns(withOverrides(base, replaced), { users: addOns.users + gifts.users, workspaces: addOns.workspaces + gifts.workspaces, storageMb: gifts.storageMb + baseStorageMb }), extraCredits),
      overridden: new Set(Object.keys(replaced) as PlanFeature[]),
      addOns,
      slots,
      extraCredits,
      websitesCovered: source === "subscription" ? (subscription?.periods[0]?.websitesCovered ?? 0) : 0,
      includesMarketing: source === "subscription" && (subscription?.periods[0]?.includesMarketing ?? true),
      includesOwnDomain: source === "subscription" && (subscription?.periods[0]?.includesOwnDomain ?? false),
      gifts,
      baseStorageMb,
    };
  }

  /** The limits of the last paid period, or null when the account never paid: what people keep with no plan. */
  private async lastPaid(accountId: string, db: Db): Promise<Limits | null> {
    const period = await db.subscriptionPeriod.findFirst({ where: { subscription: { accountId } }, orderBy: { endsAt: "desc" }, select: { limits: true } });
    return period ? parseLimits(period.limits) : null;
  }

  /**
   * What a period not bought yet would give this account: a package's limits with the staff
   * overrides in place of theirs, and the workspaces Orvistra gave on top (no paid slot). Read
   * once, it answers for every package compared.
   */
  async limitsUnder(accountId: string, db: Db = this.prisma): Promise<(limits: unknown) => Limits> {
    const [overrides, given] = await Promise.all([
      db.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true } }),
      db.accountGift.aggregate({ where: { accountId, revokedAt: null, feature: "workspaces" }, _sum: { quantity: true } }),
    ]);
    const replaced: Partial<Limits> = {};
    for (const { feature, limit } of overrides) {
      const parsed = parseLimit(limit);
      if (parsed && isPlanFeature(feature)) replaced[feature] = parsed;
    }
    return (limits) => withAddOns(withOverrides(parseLimits(limits), replaced), { workspaces: given._sum.quantity ?? 0 });
  }

  /**
   * The one answer to "may this account go live on social" (free-account.md): connecting a social
   * account and posting to one. Everything else (the AI team, campaigns, posts as drafts) is open
   * to every account, free or not (decided 2026-12-21). Refused with `plan_required` with no
   * paying subscription, and `feature_not_in_plan` when the plan leaves marketing out. Nothing
   * the account already has is touched.
   */
  async requireMarketing(accountId: string, db: Db = this.prisma): Promise<void> {
    const plan = await this.plan(accountId, db);
    if (plan.source === "none") {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "marketing", reason: "plan_required" }, "Refused: going live on social needs a plan");
      await this.counters.add("plan_required_refused");
      throw planRequired();
    }
    if (!plan.includesMarketing) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "marketing", reason: "feature_not_in_plan" }, "Refused: the plan has no marketing");
      throw featureNotInPlan("marketing");
    }
  }

  /** Whether the workspace's account may post to social now, without refusing: the sender asks it before each post. False for a workspace that is gone. */
  async marketingFor(workspaceId: string, db: Db = this.prisma): Promise<boolean> {
    const workspace = await db.workspace.findUnique({ where: { id: workspaceId }, select: { accountId: true } });
    return workspace ? (await this.plan(workspace.accountId, db)).includesMarketing : false;
  }

  /** The same for a workspace, by its account. A workspace that is gone is not found. */
  async requireMarketingFor(workspaceId: string, db: Db = this.prisma): Promise<void> {
    const workspace = await db.workspace.findUnique({ where: { id: workspaceId }, select: { accountId: true } });
    if (!workspace) throw accountNotFound();
    await this.requireMarketing(workspace.accountId, db);
  }

  /**
   * Refuses switching one more workspace's website on when every website the plan covers or a
   * slot pays for is in use (`website_not_paid`), or with no paying subscription (`plan_required`:
   * building is free, publishing is the paid switch). Call it inside the transaction that switches:
   * it locks the account row.
   */
  async checkWebsite(tx: Prisma.TransactionClient, accountId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const plan = await this.plan(accountId, tx);
    if (plan.source !== "subscription") {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "websites", reason: "plan_required" }, "Refused: a website needs a paying plan");
      throw planRequired();
    }
    const used = await tx.workspace.count({ where: { accountId, lockedAt: null, websiteOnAt: { not: null } } });
    if (used >= plan.websitesCovered + plan.slots.websites) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "websites", reason: "website_not_paid", used }, "Refused: no website slot is free");
      throw websiteNotPaid();
    }
  }

  /**
   * What the plan says about one workspace's website (sites/store.md): the one answer to "may this
   * workspace's store be public". It has its website when it is switched on (within what the plan
   * covers or a slot pays for) or staff gave it one, and only while the account pays for a plan
   * and the workspace is not locked. Null for a workspace that is gone.
   */
  async website(workspaceId: string, db: Db = this.prisma): Promise<WorkspaceWebsite | null> {
    const workspace = await db.workspace.findUnique({ where: { id: workspaceId }, select: { accountId: true, lockedAt: true, websiteOnAt: true, websiteGivenAt: true } });
    if (!workspace) return null;
    const { source, includesOwnDomain } = await this.plan(workspace.accountId, db);
    const locked = workspace.lockedAt !== null;
    const on = workspace.websiteOnAt !== null;
    const given = workspace.websiteGivenAt !== null;
    return { accountId: workspace.accountId, source, locked, on, given, has: source === "subscription" && !locked && (on || given), ownDomain: includesOwnDomain };
  }

  /**
   * Staff give one workspace a website beyond what its plan covers, or take it back, with a
   * reason (audited). A given website uses no slot and is charged to no one; it counts only while
   * the account pays for a plan. Nothing happens when it already is as asked.
   */
  async giveWebsite(accountId: string, workspaceId: string, given: boolean, reason: string, actorId: string): Promise<void> {
    const changed = await this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findFirst({ where: { id: workspaceId, accountId }, select: { websiteGivenAt: true } });
      if (!workspace) throw accountNotFound();
      if ((workspace.websiteGivenAt !== null) === given) return false;
      await tx.workspace.update({ where: { id: workspaceId }, data: { websiteGivenAt: given ? this.clock.now() : null } });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: given ? AuditAction.workspaceWebsiteGiven : AuditAction.workspaceWebsiteRemoved,
          target: { type: AuditTarget.workspace, id: workspaceId },
          before: { given: !given },
          after: { given, accountId, reason: reason.trim() },
        },
        tx,
      );
      return true;
    });
    if (changed) this.logger.info({ event: given ? EntitlementsEvent.websiteGiven : EntitlementsEvent.websiteRemoved, accountId, workspaceId, actorId }, given ? "Website given to a workspace" : "Given website removed from a workspace");
  }

  /** What one feature is limited to. */
  async limitFor(accountId: string, feature: PlanFeature, db: Db = this.prisma): Promise<Limit> {
    return (await this.plan(accountId, db)).limits[feature];
  }

  /**
   * Refuses adding one more of `feature` when it would pass the limit (`limit_reached`). With no
   * plan the limit is still what the last plan stated, and passing it is `plan_required`: more
   * cannot be bought without a plan. Call it inside the transaction that adds: it locks the account
   * row, so two requests at once cannot both take the last place.
   */
  async check(tx: Prisma.TransactionClient, accountId: string, feature: CountedFeature): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const plan = await this.plan(accountId, tx);
    const limit = plan.limits[feature];
    const used = await this.count(tx, accountId, feature);
    if (!allows(limit, used) && plan.source === "none") {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature, reason: "plan_required", used }, "Refused: no plan");
      await this.counters.add("plan_required_refused");
      throw planRequired();
    }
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
   * Refuses storing `bytes` more when they would pass the storage limit: `storage_full`, or
   * `plan_required` with no plan, when the room left is only the base storage and what was given. Call it inside the transaction that adds the file's row and its bytes:
   * it locks the account row, so two uploads at once cannot both take the last space.
   */
  async checkStorage(tx: Prisma.TransactionClient, accountId: string, bytes: number): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const plan = await this.plan(accountId, tx);
    const usedBytes = await this.storageBytes(accountId, tx);
    if (plan.source === "none" && !storageAllows(plan.limits.storageMb, usedBytes, bytes)) {
      this.logger.info({ event: EntitlementsEvent.refused, accountId, feature: "storageMb", reason: "plan_required" }, "Refused: no plan");
      await this.counters.add("plan_required_refused");
      throw planRequired();
    }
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
    const used: Record<PlanFeature, number | null> = { users, workspaces, aiCredits: null, storageMb: usedMb(storageBytes) };
    return {
      plan: plan.source,
      includesMarketing: plan.includesMarketing,
      features: LIMIT_FEATURES.map((feature) => ({
        feature,
        limit: toLimitValue(plan.limits[feature]),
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

  /** Staff's view of one account: its usage, overrides, add-ons and gifts. */
  async forStaff(accountId: string): Promise<AccountLimitsDto> {
    await this.assertAccount(accountId);
    const [usage, overrides, addOns, gifts] = await Promise.all([
      this.usage(accountId),
      this.prisma.accountLimitOverride.findMany({ where: { accountId }, select: { feature: true, limit: true, reason: true, setAt: true, setById: true } }),
      this.prisma.accountAddOn.findMany({ where: { accountId }, orderBy: { boughtAt: "desc" }, select: { id: true, feature: true, quantity: true, credits: true, paymentId: true, boughtAt: true, removedAt: true } }),
      this.prisma.accountGift.findMany({ where: { accountId }, orderBy: { givenAt: "desc" } }),
    ]);
    const staffIds = [...new Set([...overrides.map((o) => o.setById), ...gifts.flatMap((g) => (g.revokedById ? [g.givenById, g.revokedById] : [g.givenById]))])];
    const staff = staffIds.length ? await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } }) : [];
    const nameOf = new Map(staff.map((s) => [s.id, s.displayName]));
    const order = (feature: LimitFeature) => (GIFT_FEATURES as readonly LimitFeature[]).indexOf(feature);
    return {
      usage,
      overrides: overrides
        .flatMap((o) => {
          const limit = parseLimit(o.limit);
          // Only a plan's limits are overridden; the API never writes one for anything else.
          return limit && isPlanFeature(o.feature) ? [{ feature: o.feature, limit: toLimitValue(limit), reason: o.reason, setAt: o.setAt, setByName: nameOf.get(o.setById) ?? null }] : [];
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

  async setOverride(accountId: string, feature: PlanFeature, value: LimitValueDto, reason: string, actorId: string): Promise<AccountLimitsDto> {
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

  async clearOverride(accountId: string, feature: PlanFeature, reason: string, actorId: string): Promise<AccountLimitsDto> {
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

  /** Members plus invites still waiting; or workspaces in use (a locked one holds no place). */
  private async count(db: Db, accountId: string, feature: CountedFeature): Promise<number> {
    if (feature === "workspaces") return db.workspace.count({ where: { accountId, lockedAt: null } });
    const [members, invites] = await Promise.all([db.accountMember.count({ where: { accountId } }), db.invite.count({ where: { accountId, expiresAt: { gt: this.clock.now() } } })]);
    return members + invites;
  }

  private async assertAccount(accountId: string): Promise<void> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw accountNotFound();
  }
}

/** A limit as one audit value: "unlimited" or the number. */
const describe = (limit: Limit | null): string | number | null => (limit === null ? null : limit.unlimited ? "unlimited" : limit.max);
