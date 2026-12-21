import { Injectable } from "@nestjs/common";
import { missingPolicies, readSiteContent } from "@orvistra/templates";
import { isUUID } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AppConfig } from "@/config/app-config";
import { StoreAddresses } from "./store-addresses";
import { StoreBriefLink } from "./store-brief-link";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements, type WorkspaceWebsite } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { defaultLanguageRefused, previewUnavailable, publishRefused, sitesClosed, slugRefused, slugTaken, storeNotFound, storeNotSetUp } from "./errors";
import { StoreChanges } from "./store-changes";
import { isPreviewToken, newPreviewToken, previewUrl } from "./preview-rules";
import { type AccountWebsitesDto, type PreviewLinkDto, type SaveStoreDto, type SlugCheckDto, STORE_LANGUAGES, type StoreDto, type StoreLanguage, type StoreLookupDto } from "./sites.dto";
import { SitesEvent } from "./sites.events";
import { isSlug, SLUG_HOLD_DAYS, slugProblem, suggestSlug } from "./slug-rules";
import { scopeOf, type StoreScope } from "./store-scope";
import { publishRefusal, type StoreState, storeState } from "./store-state-rules";

export interface StoreRef {
  id: string;
  slug: string;
  language: StoreLanguage;
  languages: StoreLanguage[];
  /** Its own hostname while its visitors are sent there: what its pages call their address. */
  host: string | null;
}

/** A store that is set up always has one; English stands in for a row from before that was required. */
const languageOf = (value: string | null): StoreLanguage => (value === "ar" ? "ar" : "en");
/** The languages a store answers in: what it chose, its default among them whatever a row says. */
const languagesOf = (store: { languages: string[]; defaultLanguage: string | null }): StoreLanguage[] => {
  const main = languageOf(store.defaultLanguage);
  return [main, ...STORE_LANGUAGES.filter((language) => language !== main && store.languages.includes(language))];
};
/** Whether the four policies are written in the store's default language: what publishing asks for last. */
const policiesWritten = (store: { siteContent: unknown; defaultLanguage: string | null }): boolean => missingPolicies(readSiteContent(store.siteContent), languageOf(store.defaultLanguage)).length === 0;

type Db = PrismaService | Prisma.TransactionClient;
type StoreRow = { id: string; workspaceId: string; slug: string | null; languages: string[]; defaultLanguage: string | null; setUpAt: Date | null; publishedAt: Date | null; suspendedAt: Date | null; siteContent: unknown };

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOKED_UP = { id: true, slug: true, workspaceId: true, suspendedAt: true, languages: true, defaultLanguage: true } as const;
type LookedUp = Prisma.StoreGetPayload<{ select: typeof LOOKED_UP }>;
const STORE_FIELDS = { id: true, workspaceId: true, slug: true, languages: true, defaultLanguage: true, setUpAt: true, publishedAt: true, suspendedAt: true, siteContent: true } as const;

/**
 * Stores (docs/features/sites/store.md): every workspace has one. Here are its facts and its
 * address, the state the plan puts it in, and the scope a storefront request acts for.
 */
@Injectable()
export class Stores {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly config: AppConfig,
    private readonly audit: AuditLog,
    private readonly changes: StoreChanges,
    private readonly briefLink: StoreBriefLink,
    private readonly addresses: StoreAddresses,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Stores.name);
  }

  /** The kill switch for the website area: off, its routes answer `sites_closed`. Stores stay as they are. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("sites"))) throw sitesClosed();
  }

  // ---- The request path ----

  /**
   * What a host leads to (sites/publishing.md), or null when it leads nowhere: a slug no store
   * has, a draft's, a suspended store's, or an address given up by a store that is not public.
   * The state is worked out here each time, so the sites app only has to ask again to know.
   */
  async bySlug(slug: string): Promise<StoreLookupDto | null> {
    if (!isSlug(slug)) return null;
    const store = await this.prisma.store.findFirst({ where: { slug, publishedAt: { not: null } }, select: LOOKED_UP });
    if (store) return this.lookedUp(store);
    // An address a store gave up: its visitors follow the store, while the hold lasts.
    const hold = await this.prisma.storeSlugHold.findFirst({
      where: { slug, heldUntil: { gt: this.clock.now() }, store: { publishedAt: { not: null }, slug: { not: null } } },
      select: { store: { select: LOOKED_UP } },
    });
    if (!hold?.store?.slug || (await this.publicState(hold.store)) !== "published") return null;
    return { kind: "moved", id: null, slug: null, movedTo: hold.store.slug, host: await this.addresses.ownHost(hold.store), language: null, languages: [] };
  }

  /**
   * What a merchant's own hostname leads to (sites/own-domains.md), or null: one no store has, or
   * whose store is a draft or suspended. Known from the moment it is proved, so a visitor who
   * arrives before it is live, or once the plan no longer includes it, is sent to the store's
   * address on the stores domain (the answer's `host` is then null).
   */
  async byHost(hostname: string): Promise<StoreLookupDto | null> {
    const own = await this.prisma.storeDomain.findFirst({ where: { hostname: hostname.toLowerCase(), provedAt: { not: null }, store: { publishedAt: { not: null }, slug: { not: null } } }, select: { store: { select: LOOKED_UP } } });
    return own ? this.lookedUp(own.store) : null;
  }

  /** A published store as a visitor meets it, whichever of its hosts they asked for. */
  private async lookedUp(store: LookedUp): Promise<StoreLookupDto | null> {
    const state = await this.publicState(store);
    if (state === "published") return { kind: "store", id: store.id, slug: store.slug, movedTo: null, host: await this.addresses.ownHost(store), language: languageOf(store.defaultLanguage), languages: languagesOf(store) };
    return state === "unavailable" ? { kind: "unavailable", id: store.id, slug: null, movedTo: null, host: null, language: null, languages: [] } : null;
  }

  /** The state of a store that was published, as a visitor meets it. */
  private async publicState(store: { workspaceId: string; suspendedAt: Date | null }): Promise<StoreState> {
    const [website, open] = await Promise.all([this.entitlements.website(store.workspaceId), this.flags.isEnabled("storefront")]);
    if (!website) return "draft";
    return storeState({ setUp: true, published: true, suspended: store.suspendedAt !== null }, website, open);
  }

  /** Whether its visitors meet the store itself now (`bySlug` answers `store`): only then may a shopper change a cart or place an order. */
  async isPublic(scope: StoreScope): Promise<boolean> {
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { workspaceId: true, suspendedAt: true, publishedAt: true, slug: true } });
    return store?.publishedAt != null && store.slug !== null && (await this.publicState(store)) === "published";
  }

  /** A workspace's store and its address while visitors can open it, or null. */
  async publicOf(workspaceId: string): Promise<{ id: string; url: string } | null> {
    const store = await this.prisma.store.findFirst({ where: { workspaceId, publishedAt: { not: null } }, select: { id: true, workspaceId: true, suspendedAt: true, slug: true } });
    if (!store || (await this.publicState(store)) !== "published") return null;
    const url = await this.addresses.urlOf(store);
    return url ? { id: store.id, url } : null;
  }

  /** The scope of a store that exists, or null: the only way a request gets one. */
  async scope(storeId: string | undefined): Promise<StoreScope | null> {
    if (!storeId || !isUUID(storeId)) return null;
    const found = await this.prisma.store.findUnique({ where: { id: storeId }, select: { id: true } });
    return found ? scopeOf(found.id) : null;
  }

  /** The request's own store. */
  async current(scope: StoreScope): Promise<StoreRef> {
    const found = await this.prisma.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { id: true, workspaceId: true, slug: true, defaultLanguage: true, languages: true } });
    if (!found.slug) throw storeNotFound();
    return { id: found.id, slug: found.slug, language: languageOf(found.defaultLanguage), languages: languagesOf(found), host: await this.addresses.ownHost(found) };
  }

  /** The store a preview link leads to, or null: any store, published or not. A text that is not a token asks nothing. */
  async byPreviewToken(token: string): Promise<StoreRef | null> {
    if (!isPreviewToken(token)) return null;
    const found = await this.prisma.store.findUnique({ where: { previewToken: token }, select: { id: true, slug: true, defaultLanguage: true, languages: true, suspendedAt: true } });
    // A suspended store is shown to nobody, its preview included (sites/abuse-controls.md).
    return found?.slug && !found.suspendedAt ? { id: found.id, slug: found.slug, language: languageOf(found.defaultLanguage), languages: languagesOf(found), host: null } : null;
  }

  // ---- The dashboard ----

  /** The workspace's store with its state. The row is made at the first look: every workspace has a store, old ones included. */
  async forWorkspace(workspaceId: string): Promise<Omit<StoreDto, "canEdit">> {
    const website = await this.entitlements.website(workspaceId);
    if (!website) throw storeNotFound();
    const now = this.clock.now();
    const store = await this.prisma.store.upsert({ where: { workspaceId }, create: { workspaceId, languages: [], createdAt: now, updatedAt: now }, update: {}, select: STORE_FIELDS });
    return this.view(store, website, await this.flags.isEnabled("storefront"), store.setUpAt ? null : await this.suggestion(workspaceId, website.accountId));
  }

  /**
   * Saves the store's address and languages (every store is in Egypt, plan 14): the set-up the first time, a change after.
   * The address is the store's for as long as it exists. One it gives up by taking another stays
   * out of other accounts' reach for `SLUG_HOLD_DAYS`; this account can take it back.
   */
  async save(workspaceId: string, input: SaveStoreDto, actorId: string): Promise<Omit<StoreDto, "canEdit">> {
    const problem = slugProblem(input.slug);
    if (problem) throw slugRefused(problem);
    if (!input.languages.includes(input.defaultLanguage)) throw defaultLanguageRefused();
    // An address staff took back is nobody's to take (sites/abuse-controls.md).
    if (await this.blocked(input.slug)) throw slugRefused("reserved");
    await this.forWorkspace(workspaceId);
    const now = this.clock.now();
    const website = (await this.entitlements.website(workspaceId))!;
    const result = await this.prisma
      .$transaction(async (tx) => {
        const before = await tx.store.findUniqueOrThrow({ where: { workspaceId }, select: { id: true, slug: true, setUpAt: true, languages: true, defaultLanguage: true, publishedAt: true } });
        if (before.slug !== input.slug) {
          if (!(await this.free(tx, input.slug, website.accountId, before.id))) throw slugTaken();
          await tx.storeSlugHold.deleteMany({ where: { slug: input.slug } });
          if (before.slug) {
            const hold = { accountId: website.accountId, storeId: before.id, releasedAt: now, heldUntil: new Date(now.getTime() + SLUG_HOLD_DAYS * DAY_MS) };
            await tx.storeSlugHold.upsert({ where: { slug: before.slug }, create: { slug: before.slug, ...hold }, update: hold });
          }
        }
        await tx.store.update({
          where: { id: before.id },
          data: { slug: input.slug, languages: input.languages, defaultLanguage: input.defaultLanguage, setUpAt: before.setUpAt ?? now, updatedAt: now },
        });
        // Which language is at the root, and which exist: every address of the store may now lead elsewhere.
        const languagesChanged = before.setUpAt !== null && (before.defaultLanguage !== input.defaultLanguage || [...before.languages].sort().join() !== [...input.languages].sort().join());
        const slugChanged = before.slug !== null && before.slug !== input.slug;
        // Both addresses change what they lead to (the old one now sends its visitors on); a change of languages, every address of the store.
        const touched = slugChanged ? [before.slug, input.slug] : languagesChanged ? [input.slug] : [];
        const owed = touched.length > 0 ? await this.changes.write(tx, before.id, { slugs: touched }) : null;
        return { storeId: before.id, first: before.setUpAt === null, slugChanged, oldSlug: before.slug, published: before.publishedAt !== null, owed };
      })
      .catch((error: unknown) => {
        // Two stores asking for one address at the same moment: the database lets one through.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw slugTaken();
        throw error;
      });
    const fields = { accountId: website.accountId, workspaceId, storeId: result.storeId, actorId, slug: input.slug };
    if (result.first) this.logger.info({ event: SitesEvent.setUp, ...fields }, "Store set up");
    else this.logger.info({ event: result.slugChanged ? SitesEvent.slugChanged : SitesEvent.saved, ...fields }, result.slugChanged ? "Store address changed" : "Store saved");
    await this.changes.send([result.owed]);
    // The brief's link, while it is still the store's old address, follows it. A store at its own domain has not moved.
    if (result.slugChanged && result.published) await this.briefLink.moved(workspaceId, this.addresses.platformUrl(result.oldSlug), await this.addresses.urlOf({ id: result.storeId, workspaceId, slug: input.slug }), actorId);
    return this.forWorkspace(workspaceId);
  }

  /**
   * Makes the store public (sites/publishing.md): at once, with no review. Refused with the first
   * thing in the way as the error's key. Publishing a published store changes nothing.
   */
  async publish(workspaceId: string, actorId: string): Promise<Omit<StoreDto, "canEdit">> {
    const [website, open] = await Promise.all([this.entitlements.website(workspaceId), this.flags.isEnabled("storefront")]);
    if (!website) throw storeNotFound();
    const now = this.clock.now();
    const done = await this.prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, setUpAt: true, publishedAt: true, suspendedAt: true, siteContent: true, defaultLanguage: true } });
      const refusal = publishRefusal({ setUp: Boolean(store?.setUpAt), published: Boolean(store?.publishedAt), suspended: Boolean(store?.suspendedAt), policiesWritten: store ? policiesWritten(store) : false }, website, open);
      if (!store || refusal) throw publishRefused(refusal ?? "store_not_set_up");
      if (store.publishedAt) return { id: store.id, slug: store.slug, changed: false, owed: null };
      await tx.store.update({ where: { id: store.id }, data: { publishedAt: now, updatedAt: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storePublished, target: { type: AuditTarget.store, id: store.id }, before: { published: false }, after: { published: true, workspaceId, accountId: website.accountId, slug: store.slug } }, tx);
      return { id: store.id, slug: store.slug, changed: true, owed: await this.changes.write(tx, store.id, { slugs: [store.slug], pictures: true }) };
    });
    if (done.changed) {
      this.logger.info({ event: SitesEvent.published, accountId: website.accountId, workspaceId, storeId: done.id, actorId, slug: done.slug }, "Store published");
      // Its pages, and its pictures' public copies (sites/pictures.md): made on publishing, removed on unpublishing.
      await this.changes.send([done.owed]);
      // Campaigns send people to the store from now on, whatever the brief said before.
      await this.briefLink.published(workspaceId, await this.addresses.urlOf({ ...done, workspaceId }), actorId);
    }
    return this.forWorkspace(workspaceId);
  }

  /** Takes the store back to a draft: its address leads nowhere at once. Nothing is deleted. */
  async unpublish(workspaceId: string, actorId: string): Promise<Omit<StoreDto, "canEdit">> {
    const now = this.clock.now();
    const done = await this.prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, publishedAt: true, workspace: { select: { accountId: true } } } });
      if (!store) throw storeNotFound();
      if (!store.publishedAt) return { id: store.id, slug: store.slug, accountId: store.workspace.accountId, changed: false, owed: null };
      await tx.store.update({ where: { id: store.id }, data: { publishedAt: null, updatedAt: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storeUnpublished, target: { type: AuditTarget.store, id: store.id }, before: { published: true }, after: { published: false, workspaceId, accountId: store.workspace.accountId, slug: store.slug } }, tx);
      return { id: store.id, slug: store.slug, accountId: store.workspace.accountId, changed: true, owed: await this.changes.write(tx, store.id, { slugs: [store.slug], pictures: true }) };
    });
    if (done.changed) {
      this.logger.info({ event: SitesEvent.unpublished, accountId: done.accountId, workspaceId, storeId: done.id, actorId, slug: done.slug }, "Store unpublished");
      // Its pages, and its pictures' public copies (sites/pictures.md): made on publishing, removed on unpublishing.
      await this.changes.send([done.owed]);
      await this.briefLink.withdrawn(workspaceId, await this.addresses.urlOf({ ...done, workspaceId }), actorId);
    }
    return this.forWorkspace(workspaceId);
  }

  /**
   * Before a workspace is deleted, in the same transaction: its store's address is held like one
   * given up, so nobody else takes a name its visitors know the day after. The store goes with
   * the workspace, so the hold names no store and sends nobody anywhere.
   */
  async holdAddressOfDeleted(tx: Prisma.TransactionClient, workspaceId: string, accountId: string): Promise<void> {
    const store = await tx.store.findUnique({ where: { workspaceId }, select: { slug: true } });
    if (!store?.slug) return;
    const now = this.clock.now();
    const hold = { accountId, storeId: null, releasedAt: now, heldUntil: new Date(now.getTime() + SLUG_HOLD_DAYS * DAY_MS) };
    await tx.storeSlugHold.upsert({ where: { slug: store.slug }, create: { slug: store.slug, ...hold }, update: hold });
  }

  /**
   * The store's preview link (sites/preview.md). The token is made the first time the link is
   * asked for and stays until it is reset, so the link can be shared. A store that is not set up
   * has nothing to show.
   */
  async previewLink(workspaceId: string, actorId: string): Promise<PreviewLinkDto> {
    const base = this.config.get("STORES_PREVIEW_URL");
    if (!base) throw previewUnavailable();
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true, setUpAt: true, previewToken: true } });
    if (!store?.setUpAt) throw storeNotSetUp();
    let token = store.previewToken;
    if (!token) {
      // Two people asking at once: one token is written, and both get it.
      await this.prisma.store.updateMany({ where: { id: store.id, previewToken: null }, data: { previewToken: newPreviewToken() } });
      token = (await this.prisma.store.findUniqueOrThrow({ where: { id: store.id }, select: { previewToken: true } })).previewToken!;
      this.logger.info({ event: SitesEvent.previewLinkMade, workspaceId, storeId: store.id, actorId }, "Preview link made");
    }
    return { url: previewUrl(base, token) };
  }

  /** Ends the preview link: the old address stops at once, and the next ask makes a new one. */
  async resetPreviewLink(workspaceId: string, actorId: string): Promise<void> {
    const { count } = await this.prisma.store.updateMany({ where: { workspaceId, previewToken: { not: null } }, data: { previewToken: null } });
    if (count > 0) this.logger.info({ event: SitesEvent.previewLinkReset, workspaceId, actorId }, "Preview link reset");
  }

  /** Whether this workspace's store could take a slug now: the answer the form shows while the person types. */
  async slugCheck(workspaceId: string, slug: string): Promise<SlugCheckDto> {
    const problem = slugProblem(slug);
    if (problem) return { slug, available: false, problem };
    if (await this.blocked(slug)) return { slug, available: false, problem: "reserved" };
    const website = await this.entitlements.website(workspaceId);
    if (!website) throw storeNotFound();
    const own = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true } });
    const free = await this.free(this.prisma, slug, website.accountId, own?.id ?? null);
    return { slug, available: free, problem: free ? null : "taken" };
  }

  // ---- Staff ----

  /** Every workspace of an account with its website and its store's state, oldest first. */
  async forAccount(accountId: string): Promise<AccountWebsitesDto> {
    const workspaces = await this.prisma.workspace.findMany({
      where: { accountId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, store: { select: STORE_FIELDS } },
    });
    const open = await this.flags.isEnabled("storefront");
    const rows = [];
    for (const workspace of workspaces) {
      const website = (await this.entitlements.website(workspace.id))!;
      const facts = { setUp: Boolean(workspace.store?.setUpAt), published: Boolean(workspace.store?.publishedAt), suspended: Boolean(workspace.store?.suspendedAt) };
      rows.push({
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        locked: website.locked,
        website: { on: website.on, given: website.given },
        has: website.has,
        slug: workspace.store?.slug ?? null,
        state: storeState(facts, website, open),
      });
    }
    return { workspaces: rows };
  }

  // ---- Shared ----

  /** True when no other store has the slug and no other account holds it. */
  private async free(db: Db, slug: string, accountId: string, ownStoreId: string | null): Promise<boolean> {
    const [taken, held] = await Promise.all([
      db.store.findFirst({ where: { slug, ...(ownStoreId ? { id: { not: ownStoreId } } : {}) }, select: { id: true } }),
      db.storeSlugHold.findFirst({ where: { slug, heldUntil: { gt: this.clock.now() }, NOT: { accountId } }, select: { slug: true } }),
    ]);
    return !taken && !held;
  }

  /** True for an address staff took back: it reads as reserved, for everyone and with no time limit. */
  private async blocked(slug: string): Promise<boolean> {
    return (await this.prisma.blockedSlug.findUnique({ where: { slug }, select: { id: true } })) !== null;
  }

  private async suggestion(workspaceId: string, accountId: string): Promise<StoreDto["suggested"]> {
    const workspace = await this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } });
    const slug = suggestSlug(workspace.name);
    return { slug: slug && !(await this.blocked(slug)) && (await this.free(this.prisma, slug, accountId, null)) ? slug : null };
  }

  private async view(store: StoreRow, website: WorkspaceWebsite, open: boolean, suggested: StoreDto["suggested"]): Promise<Omit<StoreDto, "canEdit">> {
    const facts = { setUp: store.setUpAt !== null, published: store.publishedAt !== null, suspended: store.suspendedAt !== null, policiesWritten: policiesWritten(store) };
    const refusal = publishRefusal(facts, website, open);
    const domain = this.config.get("STORES_DOMAIN");
    return {
      id: store.id,
      setUp: facts.setUp,
      slug: store.slug,
      host: store.slug && domain ? `${store.slug}.${domain}` : null,
      ownHost: await this.addresses.ownHost(store),
      url: await this.addresses.urlOf(store),
      domain: domain ?? null,
      slugHoldDays: SLUG_HOLD_DAYS,
      languages: store.languages as StoreLanguage[],
      defaultLanguage: store.defaultLanguage as StoreLanguage | null,
      state: storeState(facts, website, open),
      publish: { allowed: refusal === null, refusal },
      website: { on: website.on, given: website.given },
      suggested,
    };
  }
}
