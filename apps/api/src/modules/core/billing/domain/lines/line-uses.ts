import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import type { SetRenewalListDto } from "../billing.dto";
import { LinesEvent } from "../billing.events";
import { LIVE_STATUSES } from "../billing-rules";
import { workspaceLocked } from "@/modules/core/accounts/accounts.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { notFound, sitesClosed } from "../errors";
import { freeSlots, LINE_FEATURES, whoStays } from "./line-rules";

/**
 * Which workspaces use what the account pays for (renewing-lines.md): locking the ones beyond the
 * plan and its slots, unlocking one into a free place, a workspace's website switch, and the
 * owner's renewal list. A slot is not tied to a workspace: the account has room for a number, and
 * `locked_at` / `website_on_at` say which workspaces fill it. Nothing is ever deleted here.
 */
@Injectable()
export class LineUses {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LineUses.name);
  }

  /**
   * Brings the account back within what it pays for, after a renewal or whenever a slot ends:
   * workspaces beyond the room are locked (those the owner let go first, then the newest), and a
   * website beyond its room is switched off the same way. A locked workspace's website goes off
   * with it. With no paying plan nothing changes: workspaces keep their state for when one returns.
   * `newPeriod` also starts the renewal list again: everything is kept until the owner says otherwise.
   */
  async settle(accountId: string, { newPeriod = false }: { newPeriod?: boolean } = {}): Promise<{ locked: number; websitesOff: number }> {
    const now = this.clock.now();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
      const plan = await this.entitlements.plan(accountId, tx);
      if (plan.source !== "subscription") return { locked: [] as string[], websitesOff: [] as string[] };
      const active = await tx.workspace.findMany({ where: { accountId, lockedAt: null }, select: { id: true, createdAt: true, keepAtRenewal: true, websiteOnAt: true, websiteKeepAtRenewal: true } });
      const room = plan.limits.workspaces;
      const { stay, leave } = whoStays(
        active.map((w) => ({ id: w.id, since: w.createdAt, keep: w.keepAtRenewal })),
        room.unlimited ? null : room.max,
      );
      if (leave.length) await tx.workspace.updateMany({ where: { id: { in: leave } }, data: { lockedAt: now, websiteOnAt: null } });

      const staying = new Set(stay);
      const sites = active.filter((w) => w.websiteOnAt && staying.has(w.id));
      const websites = whoStays(
        sites.map((w) => ({ id: w.id, since: w.websiteOnAt!, keep: w.websiteKeepAtRenewal })),
        plan.websitesCovered + plan.slots.websites,
      );
      if (websites.leave.length) await tx.workspace.updateMany({ where: { id: { in: websites.leave } }, data: { websiteOnAt: null } });
      if (newPeriod) await tx.workspace.updateMany({ where: { accountId }, data: { keepAtRenewal: true, websiteKeepAtRenewal: true } });
      return { locked: leave, websitesOff: [...websites.leave, ...active.filter((w) => w.websiteOnAt && !staying.has(w.id)).map((w) => w.id)] };
    });
    for (const workspaceId of result.locked) this.logger.info({ event: LinesEvent.workspaceLocked, accountId, workspaceId }, "Workspace locked: beyond what the plan and its slots cover");
    for (const workspaceId of result.websitesOff) this.logger.info({ event: LinesEvent.websiteOff, accountId, workspaceId, reason: "not_covered" }, "Website switched off: beyond what the plan and its slots cover");
    return { locked: result.locked.length, websitesOff: result.websitesOff.length };
  }

  /** Unlocks a workspace into a free place: refused (`limit_reached`, `plan_required`) when there is none. */
  async unlock(accountId: string, workspaceId: string, actorId: string): Promise<void> {
    const unlocked = await this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findFirst({ where: { id: workspaceId, accountId }, select: { lockedAt: true } });
      if (!workspace) throw notFound("No such workspace");
      if (!workspace.lockedAt) return false;
      await this.entitlements.check(tx, accountId, "workspaces");
      await tx.workspace.update({ where: { id: workspaceId }, data: { lockedAt: null, keepAtRenewal: true } });
      return true;
    });
    if (unlocked) this.logger.info({ event: LinesEvent.workspaceUnlocked, accountId, workspaceId, actorId }, "Workspace unlocked");
  }

  /**
   * Switches a workspace's website on, into a free website place (`website_not_paid` when there is
   * none, `plan_required` without a paying plan, `workspace_locked` for a locked workspace), or off,
   * which frees its place at once. Until stores exist (plan 10) the switch only holds the place.
   */
  async setWebsite(accountId: string, workspaceId: string, on: boolean, actorId: string): Promise<void> {
    // Off (flag `sites`): none is switched on; switching one off still works.
    if (on && !(await this.flags.isEnabled("sites"))) throw sitesClosed();
    const changed = await this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findFirst({ where: { id: workspaceId, accountId }, select: { lockedAt: true, websiteOnAt: true } });
      if (!workspace) throw notFound("No such workspace");
      if (Boolean(workspace.websiteOnAt) === on) return false;
      if (on) {
        if (workspace.lockedAt) throw workspaceLocked();
        await this.entitlements.checkWebsite(tx, accountId);
      }
      await tx.workspace.update({ where: { id: workspaceId }, data: { websiteOnAt: on ? this.clock.now() : null, websiteKeepAtRenewal: true } });
      return true;
    });
    if (changed) this.logger.info({ event: on ? LinesEvent.websiteOn : LinesEvent.websiteOff, accountId, workspaceId, actorId }, on ? "Website switched on" : "Website switched off");
  }

  /**
   * The owner's renewal list: which workspaces stay, which keep their website, and how many free
   * slots renew. Nothing changes until the renewal. The ticks on the slots follow from the list:
   * one for each kept workspace (or website) the plan does not cover, and one for each free slot kept.
   */
  async setRenewalList(accountId: string, body: SetRenewalListDto, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
      const sub = await tx.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } }, select: { id: true } });
      if (!sub) throw notFound("No live subscription");
      const active = await tx.workspace.findMany({ where: { accountId, lockedAt: null }, select: { id: true } });
      const known = new Set(active.map((w) => w.id));
      for (const item of body.workspaces) {
        if (!known.has(item.workspaceId)) throw notFound("No such workspace in use");
        await tx.workspace.update({ where: { id: item.workspaceId }, data: { keepAtRenewal: item.keep, websiteKeepAtRenewal: item.keepWebsite } });
      }

      const [plan, workspaces, lines] = await Promise.all([
        this.entitlements.plan(accountId, tx),
        tx.workspace.findMany({ where: { accountId, lockedAt: null }, select: { keepAtRenewal: true, websiteOnAt: true, websiteKeepAtRenewal: true } }),
        tx.subscriptionLine.findMany({ where: { subscriptionId: sub.id, endedAt: null }, orderBy: [{ startedAt: "asc" }, { id: "asc" }], select: { id: true, feature: true } }),
      ]);
      const limit = plan.limits.workspaces;
      const sites = workspaces.filter((w) => w.websiteOnAt);
      const use = {
        workspaces: { holders: workspaces.length, kept: workspaces.filter((w) => w.keepAtRenewal).length, covered: limit.unlimited ? Number.POSITIVE_INFINITY : limit.max - plan.slots.workspaces },
        websites: { holders: sites.length, kept: sites.filter((w) => w.keepAtRenewal && w.websiteKeepAtRenewal).length, covered: plan.websitesCovered },
      };
      for (const feature of LINE_FEATURES) {
        const mine = lines.filter((line) => line.feature === feature);
        const free = freeSlots(mine.length, use[feature].holders, use[feature].covered);
        const freeKept = Math.min(free, body.freeSlots?.[feature] ?? free);
        const ticked = Math.min(mine.length, Math.max(0, use[feature].kept - use[feature].covered) + freeKept);
        const ids = mine.map((line) => line.id);
        await tx.subscriptionLine.updateMany({ where: { id: { in: ids.slice(0, ticked) } }, data: { renews: true } });
        await tx.subscriptionLine.updateMany({ where: { id: { in: ids.slice(ticked) } }, data: { renews: false } });
      }
    });
    this.logger.info({ event: LinesEvent.renewalListChanged, accountId, actorId, workspaces: body.workspaces.length }, "Renewal list changed");
  }
}
