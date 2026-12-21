import { randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import type { Prisma } from "@/generated/prisma/client";
import { StoreAddresses } from "./store-addresses";
import { StoreBriefLink } from "./store-brief-link";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { type EmailTemplate, Notifications } from "@/modules/core/notifications/notifications.module";
import { storeNotFound, storeNotSetUp } from "./errors";
import { decodeCursor, encodeCursor } from "./list-cursor";
import type { AdminStoreDto, AdminStoresPageDto, ListStoresQuery, StoreNumbersDto } from "./moderation.dto";
import { StoreChanges } from "./store-changes";
import { SitesEvent } from "./sites.events";
import { storeState } from "./store-state-rules";

const PAGE = 25;
const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_DAYS = 7;

const LISTED = {
  id: true,
  slug: true,
  setUpAt: true,
  publishedAt: true,
  suspendedAt: true,
  updatedAt: true,
  ownDomain: { select: { hostname: true, status: true } },
  workspace: { select: { id: true, name: true, accountId: true, account: { select: { members: { where: { role: "owner" as const }, select: { user: { select: { email: true } } } } } } } },
  _count: { select: { reports: { where: { closedAt: null } } } },
} satisfies Prisma.StoreSelect;

/**
 * What staff see and do across stores (docs/features/sites/abuse-controls.md): the list with each
 * store's state, the numbers, suspending a store and taking an address back. Every change has a
 * reason, is audited, tells the owner by email (never the reason) and tells the sites app at once.
 */
@Injectable()
export class StoreModeration {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly audit: AuditLog,
    private readonly changes: StoreChanges,
    private readonly briefLink: StoreBriefLink,
    private readonly addresses: StoreAddresses,
    private readonly notifications: Notifications,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreModeration.name);
  }

  /** Stores that have an address, the last changed first: a store just published or set up is at the top. */
  async list({ filter = "all", q, cursor }: ListStoresQuery): Promise<AdminStoresPageDto> {
    const filters: Prisma.StoreWhereInput[] = [{ slug: { not: null } }];
    if (filter === "published") filters.push({ publishedAt: { not: null }, suspendedAt: null });
    if (filter === "suspended") filters.push({ suspendedAt: { not: null } });
    if (filter === "reported") filters.push({ reports: { some: { closedAt: null } } });
    const part = q?.trim().toLowerCase();
    if (part) filters.push({ OR: [{ slug: { contains: part } }, { ownDomain: { hostname: { contains: part } } }] });
    const after = decodeCursor(cursor);
    if (after) filters.push({ OR: [{ updatedAt: { lt: after.at } }, { updatedAt: after.at, id: { lt: after.id } }] });

    const rows = await this.prisma.store.findMany({ where: { AND: filters }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: PAGE + 1, select: LISTED });
    const page = rows.slice(0, PAGE);
    const open = await this.flags.isEnabled("storefront");
    const items = await Promise.all(page.map((row) => this.view(row, open)));
    const last = page.at(-1);
    return { items, nextCursor: rows.length > PAGE && last ? encodeCursor(last.updatedAt, last.id) : null };
  }

  /** Counts from what stores keep. A published store that is unavailable (its plan's doing) counts as published: that is worked out per store, in the list. */
  async numbers(): Promise<Omit<StoreNumbersDto, "fillsUsed" | "fillsFailed" | "fillsRunning">> {
    const since = new Date(this.clock.now().getTime() - NEW_DAYS * DAY_MS);
    const live = { publishedAt: { not: null }, suspendedAt: null };
    const [setUp, published, suspended, setUpLast7Days, publishedLast7Days, openReports, blockedAddresses] = await Promise.all([
      this.prisma.store.count({ where: { slug: { not: null } } }),
      this.prisma.store.count({ where: live }),
      this.prisma.store.count({ where: { suspendedAt: { not: null } } }),
      this.prisma.store.count({ where: { setUpAt: { gte: since } } }),
      this.prisma.store.count({ where: { ...live, publishedAt: { gte: since } } }),
      this.prisma.storeReport.count({ where: { closedAt: null } }),
      this.prisma.blockedSlug.count(),
    ]);
    return { setUp, published, suspended, setUpLast7Days, publishedLast7Days, openReports, blockedAddresses };
  }

  /**
   * Takes a store away from the public, or gives it back. Suspended: its address answers "no
   * store" and its preview link stops; what it was (published or a draft) is kept, so lifting the
   * suspension puts it back as it was. Nothing happens when it already is as asked.
   */
  async suspend(storeId: string, suspended: boolean, reason: string, staffId: string): Promise<AdminStoreDto> {
    const now = this.clock.now();
    const changed = await this.prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { id: storeId }, select: { slug: true, suspendedAt: true, workspace: { select: { accountId: true } } } });
      if (!store) throw storeNotFound();
      if ((store.suspendedAt !== null) === suspended) return null;
      await tx.store.update({ where: { id: storeId }, data: { suspendedAt: suspended ? now : null, updatedAt: now } });
      await this.audit.record(
        {
          actor: staffActor(staffId),
          action: suspended ? AuditAction.storeSuspended : AuditAction.storeRestored,
          target: { type: AuditTarget.store, id: storeId },
          before: { suspended: !suspended },
          after: { suspended, accountId: store.workspace.accountId, slug: store.slug, reason: reason.trim() },
        },
        tx,
      );
      // A suspended store shows nothing, its pictures included; lifting it makes them again.
      return { slug: store.slug, accountId: store.workspace.accountId, owed: await this.changes.write(tx, storeId, { slugs: [store.slug], pictures: true }) };
    });
    if (changed) {
      this.logger.info({ event: suspended ? SitesEvent.suspended : SitesEvent.restored, storeId, accountId: changed.accountId, slug: changed.slug, staffId }, suspended ? "Store suspended" : "Store suspension lifted");
      await this.changes.send([changed.owed]);
      if (changed.slug) await this.tellOwner(storeId, suspended ? "store_suspended" : "store_restored", changed.slug, now);
    }
    return this.one(storeId);
  }

  /**
   * Takes a store's address back (it imitates a name that is someone else's): the address is
   * blocked for everyone with no time limit and leads nowhere, and the store becomes a draft on a
   * generated address until its owner chooses another and publishes again.
   */
  async takeBackAddress(storeId: string, reason: string, staffId: string): Promise<AdminStoreDto> {
    const now = this.clock.now();
    const before = await this.prisma.store.findUnique({ where: { id: storeId }, select: { id: true, workspaceId: true, slug: true } });
    const was = before && (await this.addresses.urlOf(before));
    const done = await this.prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { id: storeId }, select: { slug: true, publishedAt: true, workspaceId: true, workspace: { select: { accountId: true } } } });
      if (!store) throw storeNotFound();
      if (!store.slug) throw storeNotSetUp();
      const from = store.slug;
      // Not a word anyone chose: it says nothing and collides with nothing.
      const to = `store-${randomBytes(5).toString("hex")}`;
      await tx.blockedSlug.upsert({ where: { slug: from }, create: { slug: from, blockedAt: now }, update: {} });
      // No hold either: the account that lost it cannot take it back.
      await tx.storeSlugHold.deleteMany({ where: { slug: from } });
      await tx.store.update({ where: { id: storeId }, data: { slug: to, publishedAt: null, updatedAt: now } });
      await this.audit.record(
        { actor: staffActor(staffId), action: AuditAction.storeAddressTakenBack, target: { type: AuditTarget.store, id: storeId }, before: { slug: from, published: store.publishedAt !== null }, after: { slug: to, published: false, accountId: store.workspace.accountId, reason: reason.trim() } },
        tx,
      );
      return { from, to, accountId: store.workspace.accountId, workspaceId: store.workspaceId, owed: await this.changes.write(tx, storeId, { slugs: [from, to], pictures: true }) };
    });
    this.logger.info({ event: SitesEvent.addressTakenBack, storeId, accountId: done.accountId, slug: done.from, newSlug: done.to, staffId }, "Store address taken back");
    await this.changes.send([done.owed]);
    // Campaigns no longer send people to an address that leads nowhere.
    await this.briefLink.withdrawn(done.workspaceId, was, null);
    await this.tellOwner(storeId, "store_address_taken_back", done.from, now);
    return this.one(storeId);
  }

  private async one(storeId: string): Promise<AdminStoreDto> {
    const row = await this.prisma.store.findUnique({ where: { id: storeId }, select: LISTED });
    if (!row) throw storeNotFound();
    return this.view(row, await this.flags.isEnabled("storefront"));
  }

  private async view(row: Prisma.StoreGetPayload<{ select: typeof LISTED }>, open: boolean): Promise<AdminStoreDto> {
    const facts = { setUp: row.setUpAt !== null, published: row.publishedAt !== null, suspended: row.suspendedAt !== null };
    const website = await this.entitlements.website(row.workspace.id);
    return {
      id: row.id,
      slug: row.slug ?? "",
      url: await this.addresses.urlOf({ id: row.id, workspaceId: row.workspace.id, slug: row.slug }),
      ownDomain: row.ownDomain,
      accountId: row.workspace.accountId,
      workspaceId: row.workspace.id,
      workspaceName: row.workspace.name,
      ownerEmail: row.workspace.account.members[0]?.user.email ?? "",
      state: website ? storeState(facts, website, open) : "draft",
      setUpAt: (row.setUpAt ?? row.updatedAt).toISOString(),
      publishedAt: row.publishedAt?.toISOString() ?? null,
      suspendedAt: row.suspendedAt?.toISOString() ?? null,
      openReports: row._count.reports,
    };
  }

  /** The account's owner hears what happened, in their language. Never why: that stays with staff. */
  private async tellOwner(storeId: string, template: Extract<EmailTemplate, "store_suspended" | "store_restored" | "store_address_taken_back">, slug: string, now: Date): Promise<void> {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { workspace: { select: { name: true, account: { select: { members: { where: { role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } } } } } } },
    });
    const owner = store?.workspace.account.members[0]?.user;
    if (!store || !owner) return;
    const domain = this.config.get("STORES_DOMAIN");
    // Job ids are logged: the key holds ids and a time, never the address.
    await this.notifications.send({ template, to: owner.email, locale: owner.locale, params: { name: owner.name, workspace: store.workspace.name, address: domain ? `${slug}.${domain}` : slug } }, `${template}-${storeId}-${String(now.getTime())}`);
  }
}
