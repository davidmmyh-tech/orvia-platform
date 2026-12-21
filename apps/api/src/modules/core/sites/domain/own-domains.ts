import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import { Prisma, type StoreDomain, type StoreDomainProblem } from "@/generated/prisma/client";
import { type AuditActor, AuditAction, AuditLog, AuditTarget } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError } from "@/infra/providers/provider-error";
import { STORE_DOMAINS, StoreDomainErrorCode, type StoreDomainProvider, type StoreDomainSlot } from "@/infra/providers/store-domains/store-domains.port";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { domainCheckFailed, domainNotFound, domainNotInPlan, domainRefused, domainsClosed, domainTaken, storeNotFound, storeNotSetUp } from "./errors";
import type { DomainNumbersDto, OwnDomainDto } from "./own-domain.dto";
import {
  CHECK_AGAIN_MS,
  confirmLook,
  DOMAIN_WAIT_DAYS,
  forwardFrom,
  liveVerdict,
  newProofToken,
  nextLiveLook,
  nextLook,
  ownUrl,
  platformDomains,
  proofName,
  proofValue,
  readOwnHostname,
  recordsOf,
  registeredDomain,
  waitedSince,
  waitEnds,
} from "./own-domain-rules";
import { SitesEvent } from "./sites.events";
import { StoreAddresses } from "./store-addresses";
import { StoreBriefLink } from "./store-brief-link";
import { StoreChanges } from "./store-changes";

/** Which store: the dashboard names its workspace, staff name the store. */
export type StoreKey = { workspaceId: string } | { id: string };

const STORE = { id: true, slug: true, workspaceId: true, publishedAt: true, workspace: { select: { accountId: true } } } satisfies Prisma.StoreSelect;
type StoreRow = Prisma.StoreGetPayload<{ select: typeof STORE }>;

/** Domains looked at in one round, and hostnames removed in one. */
const SWEEP_BATCH = 50;
const LOOKS_AT_ONCE = 5;
/** After this many tries a removal waits for staff to look into it. */
export const MAX_REMOVAL_ATTEMPTS = 20;

const isTaken = (error: unknown): boolean => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Stores at their merchant's own domain (docs/features/sites/own-domains.md). A domain is proved
 * with a TXT record, then routed to us by the service behind the port, and the store moves there
 * once visitors reach it with a certificate. The worker looks at every domain on its own time;
 * a person's "check now" is the same look. Every step names the state it leaves, so two looks at
 * one moment do its work once.
 */
@Injectable()
export class OwnDomains {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORE_DOMAINS) private readonly provider: StoreDomainSlot,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly addresses: StoreAddresses,
    private readonly changes: StoreChanges,
    private readonly briefLink: StoreBriefLink,
    private readonly notifications: Notifications,
    private readonly audit: AuditLog,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OwnDomains.name);
  }

  // ---- What a person does ----

  async read(key: StoreKey): Promise<OwnDomainDto> {
    return this.view(await this.store(key));
  }

  /**
   * Asks for a domain: the answer holds the records to add. Another than the one before replaces
   * it, and the store is back at its Orvistra address until the new one is live. A domain the
   * account has asked for in another of its stores keeps its proof: one record serves them all.
   */
  async connect(key: StoreKey, typed: string, actor: AuditActor, reason?: string): Promise<OwnDomainDto> {
    const store = await this.store(key);
    const provider = await this.open();
    if (!store.slug) throw storeNotSetUp();
    await this.requirePlan(store);
    const read = readOwnHostname(typed, this.platform(provider));
    if (typeof read === "string") throw domainRefused(read);
    const { hostname, domain } = read;
    if (await this.takenByAnother(hostname, store.id)) throw domainTaken();
    const before = await this.prisma.storeDomain.findUnique({ where: { storeId: store.id } });
    if (before?.hostname === hostname) return this.look(store, before, true);

    if (before) await this.drop(store, before, actor, reason);
    const now = this.clock.now();
    const accountId = store.workspace.accountId;
    const known = await this.prisma.storeDomain.findMany({ where: { store: { workspace: { accountId } } }, select: { hostname: true, proofToken: true } });
    const proofToken = known.find((row) => registeredDomain(row.hostname) === domain)?.proofToken ?? newProofToken();
    const row = await this.prisma
      .$transaction(async (tx) => {
        const made = await tx.storeDomain.create({ data: { storeId: store.id, hostname, proofToken, waitingSince: now, nextCheckAt: now, createdAt: now } });
        await this.audit.record({ actor, action: AuditAction.storeDomainAdded, target: { type: AuditTarget.store, id: store.id }, after: { hostname, accountId, ...(reason ? { reason: reason.trim() } : {}) } }, tx);
        return made;
      })
      .catch((error: unknown) => {
        // Two admins at one moment: one row a store, and the first is there to read.
        if (isTaken(error)) return this.prisma.storeDomain.findUniqueOrThrow({ where: { storeId: store.id } });
        throw error;
      });
    this.logger.info({ event: SitesEvent.domainAdded, storeId: store.id, domainId: row.id, hostname, actorType: actor.type }, "Own domain added");
    // Connected at once where the records are there already; that they are not yet is no error.
    return this.look(store, row, true);
  }

  /** Looks at the domain now. One that was stopped starts its days again. */
  async check(key: StoreKey): Promise<OwnDomainDto> {
    const store = await this.store(key);
    const row = await this.prisma.storeDomain.findUnique({ where: { storeId: store.id } });
    if (!row) throw domainNotFound();
    return this.look(store, row, false);
  }

  /** Lets the domain go: the store is back at its Orvistra address at once, and whoever proves the domain may use it. */
  async release(key: StoreKey, actor: AuditActor, reason?: string): Promise<OwnDomainDto> {
    const store = await this.store(key);
    const row = await this.prisma.storeDomain.findUnique({ where: { storeId: store.id } });
    if (row) await this.drop(store, row, actor, reason);
    return this.view(store);
  }

  // ---- The worker, and staff's numbers ----

  /** One round: domains nobody proved in time, those whose time to be looked at came, and hostnames to take off the service. */
  async sweep(): Promise<void> {
    await this.forgetUnproved();
    const provider = this.provider;
    if (!provider) return;
    const due = await this.prisma.storeDomain.findMany({ where: { nextCheckAt: { lte: this.clock.now() } }, orderBy: { nextCheckAt: "asc" }, take: SWEEP_BATCH, include: { store: { select: STORE } } });
    for (let at = 0; at < due.length; at += LOOKS_AT_ONCE) {
      await Promise.all(due.slice(at, at + LOOKS_AT_ONCE).map(({ store, ...row }) => this.advance(provider, store, row).catch((error: unknown) => this.notLooked(row, error))));
    }
    await this.drainRemovals(provider);
  }

  async numbers(): Promise<DomainNumbersDto> {
    const [byStatus, removalsWaiting, removalsStuck] = await Promise.all([
      this.prisma.storeDomain.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.storeDomainRemoval.count({ where: { attempts: { lt: MAX_REMOVAL_ATTEMPTS } } }),
      this.prisma.storeDomainRemoval.count({ where: { attempts: { gte: MAX_REMOVAL_ATTEMPTS } } }),
    ]);
    const count = (status: StoreDomain["status"]): number => byStatus.find((row) => row.status === status)?._count._all ?? 0;
    return { offered: this.provider !== null, live: count("live"), connecting: count("connecting"), unproved: count("unproved"), stopped: count("stopped"), removalsWaiting, removalsStuck };
  }

  // ---- One look ----

  /** A person's look. `quiet`: that DNS or the service is away is not an error (they asked for something else). */
  private async look(store: StoreRow, row: StoreDomain, quiet: boolean): Promise<OwnDomainDto> {
    const now = this.clock.now();
    if (row.status !== "stopped" && row.checkedAt && now.getTime() - row.checkedAt.getTime() < CHECK_AGAIN_MS) return this.view(store);
    const provider = await this.open();
    let current = row;
    if (row.status === "stopped") {
      await this.requirePlan(store);
      current = await this.prisma.storeDomain.update({ where: { id: row.id }, data: { status: "connecting", problem: null, waitingSince: now, nextCheckAt: now } });
    }
    try {
      await this.advance(provider, store, current);
    } catch (error) {
      await this.notLooked(current, error);
      if (!quiet) throw domainCheckFailed();
    }
    return this.view(store);
  }

  /** Looks once and moves the domain as far as what is found allows. */
  private async advance(provider: StoreDomainProvider, store: StoreRow, row: StoreDomain): Promise<void> {
    if (row.status === "live") return this.lookAtLive(provider, store, row);
    if (row.status === "stopped") return;
    let current = row;
    if (!row.provedAt) {
      const domain = registeredDomain(row.hostname) ?? row.hostname;
      if (!(await provider.hasProof(proofName(domain), proofValue(row.proofToken)))) return this.waits(row, "proof_missing");
      const proved = await this.prove(store, row);
      if (!proved) return;
      current = proved;
    }
    const state = await provider.connect(current.hostname).catch((error: unknown) => {
      if (error instanceof ProviderError && error.errorCode === StoreDomainErrorCode.hostnameRefused) return "refused" as const;
      throw error;
    });
    if (state === "refused") return this.stop(store, current, "refused");
    if (state === "live") return this.goLive(store, current);
    const problem = state === "securing" || (await provider.pointsHere(current.hostname)) ? "securing" : "not_pointing";
    return waitEnds(current.waitingSince) <= this.clock.now() ? this.stop(store, current, problem) : this.waits(current, problem);
  }

  /** The domain is this store's: no other can take it now. Null when another store proved it first. */
  private async prove(store: StoreRow, row: StoreDomain): Promise<StoreDomain | null> {
    const now = this.clock.now();
    try {
      await this.prisma.storeDomain.updateMany({ where: { id: row.id, provedAt: null }, data: { status: "connecting", provedAt: now, waitingSince: now, problem: null } });
    } catch (error) {
      if (!isTaken(error)) throw error;
      await this.waits(row, "taken");
      return null;
    }
    this.logger.info({ event: SitesEvent.domainProved, storeId: store.id, domainId: row.id, hostname: row.hostname }, "Own domain proved");
    return this.prisma.storeDomain.findUnique({ where: { id: row.id } });
  }

  private async goLive(store: StoreRow, row: StoreDomain): Promise<void> {
    const now = this.clock.now();
    const owed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.storeDomain.updateMany({ where: { id: row.id, status: "connecting" }, data: { status: "live", problem: null, liveAt: now, checkedAt: now, nextCheckAt: nextLiveLook(now) } });
      return count === 1 ? this.changes.write(tx, store.id, { slugs: [store.slug], hosts: [row.hostname] }) : null;
    });
    if (!owed) return;
    this.logger.info({ event: SitesEvent.domainLive, storeId: store.id, domainId: row.id, hostname: row.hostname }, "Own domain live");
    await this.changes.send([owed]);
    await this.follow(store, this.addresses.platformUrl(store.slug), await this.addresses.urlOf(store));
    await this.tellOwner(store, "store_domain_live", row.hostname, now);
  }

  private async lookAtLive(provider: StoreDomainProvider, store: StoreRow, row: StoreDomain): Promise<void> {
    const now = this.clock.now();
    const state = await provider.state(row.hostname);
    const verdict = liveVerdict(state, row.problem !== null);
    if (verdict === "fine") {
      await this.prisma.storeDomain.updateMany({ where: { id: row.id, status: "live" }, data: { problem: null, checkedAt: now, nextCheckAt: nextLiveLook(now) } });
      return;
    }
    const problem = state === "securing" ? "securing" : "not_pointing";
    if (verdict === "suspect") {
      await this.prisma.storeDomain.updateMany({ where: { id: row.id, status: "live" }, data: { problem, checkedAt: now, nextCheckAt: confirmLook(now) } });
      return;
    }
    // Visitors no longer reach the store there: it is at its Orvistra address again, and the domain has its days to come back.
    const owed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.storeDomain.updateMany({ where: { id: row.id, status: "live" }, data: { status: "connecting", problem, waitingSince: now, checkedAt: now, nextCheckAt: nextLook(now, now) } });
      return count === 1 ? this.changes.write(tx, store.id, { slugs: [store.slug], hosts: [row.hostname] }) : null;
    });
    if (!owed) return;
    this.logger.warn({ event: SitesEvent.domainLost, storeId: store.id, domainId: row.id, hostname: row.hostname, problem }, "Own domain no longer leads to the store");
    await this.changes.send([owed]);
    await this.follow(store, this.ownUrl(row), this.addresses.platformUrl(store.slug));
    await this.tellOwner(store, "store_domain_lost", row.hostname, now);
  }

  private async waits(row: StoreDomain, problem: StoreDomainProblem): Promise<void> {
    const now = this.clock.now();
    await this.prisma.storeDomain.updateMany({ where: { id: row.id, status: row.status }, data: { problem, checkedAt: now, nextCheckAt: nextLook(row.waitingSince, now) } });
  }

  /** It did not get there: it is taken off the service (it costs money there), and nothing looks at it until a person asks. */
  private async stop(store: StoreRow, row: StoreDomain, problem: StoreDomainProblem): Promise<void> {
    const now = this.clock.now();
    const stopped = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.storeDomain.updateMany({ where: { id: row.id, status: "connecting" }, data: { status: "stopped", problem, checkedAt: now, nextCheckAt: null } });
      if (count === 1) await tx.storeDomainRemoval.create({ data: { hostname: row.hostname, queuedAt: now } });
      return count === 1;
    });
    if (!stopped) return;
    this.logger.info({ event: SitesEvent.domainStopped, storeId: store.id, domainId: row.id, hostname: row.hostname, problem }, "Own domain not connected");
    await this.tellOwner(store, "store_domain_stopped", row.hostname, now);
  }

  /** DNS or the service could not be asked: nothing is known to have changed, so only the time to look again does. */
  private async notLooked(row: StoreDomain, error: unknown): Promise<void> {
    const known = error instanceof ProviderError;
    await this.prisma.storeDomain.updateMany({ where: { id: row.id, status: { not: "stopped" } }, data: { nextCheckAt: nextLook(row.waitingSince, this.clock.now()) } });
    this.logger.warn({ event: SitesEvent.domainNotLooked, domainId: row.id, hostname: row.hostname, errorCode: known ? error.errorCode : "unknown", err: known ? undefined : error }, "Own domain could not be looked at");
  }

  // ---- Letting go ----

  private async drop(store: StoreRow, row: StoreDomain, actor: AuditActor, reason?: string): Promise<void> {
    const owed = await this.prisma.$transaction(async (tx) => {
      // The database queues the hostname's removal at the service.
      const { count } = await tx.storeDomain.deleteMany({ where: { id: row.id } });
      if (count === 0) return null;
      await this.audit.record(
        { actor, action: AuditAction.storeDomainRemoved, target: { type: AuditTarget.store, id: store.id }, before: { hostname: row.hostname, status: row.status }, after: { accountId: store.workspace.accountId, ...(reason ? { reason: reason.trim() } : {}) } },
        tx,
      );
      return this.changes.write(tx, store.id, { slugs: [store.slug], hosts: [row.hostname] });
    });
    if (!owed) return;
    this.logger.info({ event: SitesEvent.domainRemoved, storeId: store.id, domainId: row.id, hostname: row.hostname, actorType: actor.type }, "Own domain removed");
    await this.changes.send([owed]);
    if (row.status === "live") await this.follow(store, this.ownUrl(row), this.addresses.platformUrl(store.slug));
  }

  /** Nobody proved it in its days. It was never at the service, so nothing is owed there. */
  private async forgetUnproved(): Promise<void> {
    const { count } = await this.prisma.storeDomain.deleteMany({ where: { provedAt: null, waitingSince: { lt: waitedSince(this.clock.now()) } } });
    if (count > 0) this.logger.info({ event: SitesEvent.domainsForgotten, count }, "Own domains nobody proved were removed");
  }

  private async drainRemovals(provider: StoreDomainProvider): Promise<void> {
    const queued = await this.prisma.storeDomainRemoval.findMany({ where: { attempts: { lt: MAX_REMOVAL_ATTEMPTS } }, orderBy: [{ attempts: "asc" }, { queuedAt: "asc" }], take: SWEEP_BATCH });
    for (const { id, hostname } of queued) {
      try {
        // Proved again since, by whoever: it is in use, and taking it off would take their store down.
        const inUse = await this.prisma.storeDomain.count({ where: { hostname, provedAt: { not: null }, status: { in: ["connecting", "live"] } } });
        if (inUse === 0) await provider.remove(hostname);
        await this.prisma.storeDomainRemoval.deleteMany({ where: { id } });
      } catch (error) {
        const lastError = error instanceof ProviderError ? error.errorCode : "unknown";
        await this.prisma.storeDomainRemoval.updateMany({ where: { id }, data: { attempts: { increment: 1 }, lastError } });
        this.logger.warn({ event: SitesEvent.domainNotRemoved, removalId: id, hostname, errorCode: lastError }, "Own domain could not be taken off the service; it will be tried again");
      }
    }
  }

  // ---- Shared ----

  /** Refused while own domains are closed (flag `own_domains`), or when this server has no service for them. */
  private async open(): Promise<StoreDomainProvider> {
    if (!this.provider || !(await this.flags.isEnabled("own_domains"))) throw domainsClosed();
    return this.provider;
  }

  private async requirePlan(store: StoreRow): Promise<void> {
    if (!(await this.entitlements.website(store.workspaceId))?.ownDomain) throw domainNotInPlan();
  }

  private platform(provider: StoreDomainProvider): string[] {
    return platformDomains([this.config.get("STORES_DOMAIN"), this.config.get("STORES_PREVIEW_URL"), this.config.get("DASHBOARD_URL"), this.config.get("API_PUBLIC_URL"), provider.simulated ? undefined : provider.target]);
  }

  private async store(key: StoreKey): Promise<StoreRow> {
    const store = await this.prisma.store.findUnique({ where: key, select: STORE });
    if (!store) throw storeNotFound();
    return store;
  }

  private async takenByAnother(hostname: string, storeId: string): Promise<boolean> {
    return (await this.prisma.storeDomain.count({ where: { hostname, provedAt: { not: null }, storeId: { not: storeId } } })) > 0;
  }

  private ownUrl(row: StoreDomain): string | null {
    return ownUrl(row.hostname, this.config.get("STORES_PREVIEW_URL"));
  }

  /** The brief sends people to the store's address while it is still the one before (docs/features/sites/seo.md). Only a public store's. */
  private async follow(store: StoreRow, from: string | null, to: string | null): Promise<void> {
    if (store.publishedAt && to && from !== to) await this.briefLink.moved(store.workspaceId, from, to, null);
  }

  private async view(store: StoreRow): Promise<OwnDomainDto> {
    const [row, website, on] = await Promise.all([this.prisma.storeDomain.findUnique({ where: { storeId: store.id } }), this.entitlements.website(store.workspaceId), this.flags.isEnabled("own_domains")]);
    const included = website?.ownDomain ?? false;
    const waiting = row?.status === "unproved" || row?.status === "connecting";
    return {
      open: on && this.provider !== null,
      included,
      waitDays: DOMAIN_WAIT_DAYS,
      domain: row && {
        hostname: row.hostname,
        status: row.status,
        problem: row.problem,
        inUse: row.status === "live" && included,
        records: this.provider ? recordsOf(row, this.provider.target) : [],
        forwardFrom: forwardFrom(row.hostname),
        checkedAt: row.checkedAt?.toISOString() ?? null,
        waitsUntil: waiting ? waitEnds(row.waitingSince).toISOString() : null,
        liveAt: row.liveAt?.toISOString() ?? null,
      },
    };
  }

  private async tellOwner(store: StoreRow, template: "store_domain_live" | "store_domain_lost" | "store_domain_stopped", hostname: string, now: Date): Promise<void> {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: store.workspaceId }, select: { name: true, account: { select: { members: { where: { role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } } } } } });
    const owner = workspace?.account.members[0]?.user;
    if (!workspace || !owner) return;
    const link = `${this.config.get("DASHBOARD_URL")}/w/${store.workspaceId}/website`;
    await this.notifications.send({ template, to: owner.email, locale: owner.locale, params: { name: owner.name, workspace: workspace.name, domain: hostname, link } }, `${template}-${store.id}-${String(now.getTime())}`);
  }
}
