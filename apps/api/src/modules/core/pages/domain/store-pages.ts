import { Injectable } from "@nestjs/common";
import { type Language, picturesInPage, videosInPage } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, systemActor, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Catalogs, freeSlug, isCatalogSlug, slugFrom, textOf, tidyText } from "@/modules/core/commerce/commerce.module";
import { Files } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { StoreChanges } from "@/modules/core/sites/sites.module";
import { pageChanged, pageNotFound, pageNotReady, pagesClosed, refused } from "./errors";
import { cleanPage, pageHtml } from "./page-cleaner";
import { bodiesOf, missingToPublish, PAGE_LIMITS, type PageBodies, pageStateOf } from "./page-rules";
import { PagesEvent } from "./pages.events";
import type { CreateStorePageDto, SavedPageDraftDto, SavePageDraftDto, SaveStorePageDto, StorePageDto, StorePagesDto, StorePageSummaryDto } from "./store-pages.dto";

const summarySelect = { id: true, kind: true, campaignId: true, title: true, slug: true, inMenu: true, listed: true, publishedAt: true, revision: true, liveRevision: true, updatedAt: true } as const satisfies Prisma.StorePageSelect;
const pageSelect = { ...summarySelect, description: true, draft: true, firstPublishedAt: true } as const satisfies Prisma.StorePageSelect;
type SummaryRow = Prisma.StorePageGetPayload<{ select: typeof summarySelect }>;
type Row = Prisma.StorePageGetPayload<{ select: typeof pageSelect }>;
type Tx = Prisma.TransactionClient;
/** Nobody: a campaign's task whose person was deleted since. */
const actorOf = (actorId: string | null) => (actorId ? userActor(actorId) : systemActor());

/**
 * A page the team wrote that waits for a person to publish it: never public, and written by the Web
 * designer, asked from the editor (a run that ended `done` and was not put back) or by a campaign's
 * task whose draft was approved (before that, the task itself is what waits).
 */
const TEAM_DRAFT: Prisma.StorePageWhereInput = { publishedAt: null, OR: [{ runs: { some: { status: "done", revision: { not: null } } } }, { taskDrafts: { some: { task: { status: "approved" } } } }] };

const summaryOf = (row: SummaryRow): StorePageSummaryDto => ({
  id: row.id,
  kind: row.kind,
  campaignId: row.campaignId,
  title: textOf(row.title),
  slug: row.slug,
  state: pageStateOf(row),
  inMenu: row.inMenu,
  listed: row.listed,
  updatedAt: row.updatedAt.toISOString(),
});

/**
 * A store's custom pages as its owner works on them (docs/features/sites/custom-pages.md). Unlike
 * the rest of the site a page has a draft: what is saved is cleaned and kept apart, and visitors
 * see it only when it is published. Its title, address and place in the menu apply at once.
 */
@Injectable()
export class StorePages {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly flags: FeatureFlags,
    private readonly changes: StoreChanges,
    private readonly files: Files,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorePages.name);
  }

  isOpen(): Promise<boolean> {
    return this.flags.isEnabled("site_pages");
  }

  async assertOpen(): Promise<void> {
    if (!(await this.isOpen())) throw pagesClosed();
  }

  async list(workspaceId: string): Promise<Omit<StorePagesDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const [rows, teamDrafts] = await Promise.all([
      this.prisma.storePage.findMany({ where: { storeId: store.id }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], select: summarySelect }),
      this.prisma.storePage.count({ where: { storeId: store.id, ...TEAM_DRAFT } }),
    ]);
    return { items: rows.map(summaryOf), canAdd: rows.length < PAGE_LIMITS.perStore, teamDrafts };
  }

  /** The pages the list counts as `teamDrafts`, newest first. */
  async teamDrafts(workspaceId: string): Promise<StorePageSummaryDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    return (await this.prisma.storePage.findMany({ where: { storeId: store.id, ...TEAM_DRAFT }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], select: summarySelect })).map(summaryOf);
  }

  async get(workspaceId: string, pageId: string): Promise<Omit<StorePageDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.prisma.storePage.findFirst({ where: { id: pageId, storeId: store.id }, select: pageSelect });
    if (!row) throw pageNotFound();
    return this.toDto(row, store.defaultLanguage);
  }

  async create(workspaceId: string, input: CreateStorePageDto, actorId: string | null): Promise<Omit<StorePageDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const title = tidyText(input.title);
    if (!title.en && !title.ar) throw refused("title", "required");
    if (input.kind === "campaign" && !input.campaignId) throw refused("campaignId", "required");
    if (input.kind !== "campaign" && input.campaignId) throw refused("campaignId", "campaign_pages_only");
    if (input.campaignId && !(await this.prisma.campaign.findFirst({ where: { id: input.campaignId, workspaceId }, select: { id: true } }))) throw refused("campaignId", "unknown");
    const now = this.clock.now();
    const row = await this.changing(store.id, false, async (tx) => {
      const pages = await tx.storePage.findMany({ where: { storeId: store.id }, select: { slug: true } });
      if (pages.length >= PAGE_LIMITS.perStore) throw refused("pages", "too_many");
      const slug = freeSlug(slugFrom(title.en, "page").slice(0, PAGE_LIMITS.slug - 4).replace(/-+$/, ""), new Set(pages.map((page) => page.slug)));
      const made = await tx.storePage.create({
        data: { storeId: store.id, kind: input.kind, campaignId: input.campaignId ?? null, title: { ...title }, description: { en: "", ar: "" }, slug, draft: {}, createdById: actorId, createdAt: now, updatedAt: now },
        select: pageSelect,
      });
      await this.audit.record({ actor: actorOf(actorId), action: AuditAction.pageCreated, target: { type: AuditTarget.storePage, id: made.id }, after: { workspaceId, kind: made.kind, slug } }, tx);
      return made;
    });
    this.logger.info({ event: PagesEvent.created, workspaceId, storeId: store.id, pageId: row.id, kind: row.kind, actorId }, "Custom page created");
    return this.toDto(row, store.defaultLanguage);
  }

  /** Its title, description, address, menu and listing. A public page shows them at once. */
  async save(workspaceId: string, pageId: string, input: SaveStorePageDto, actorId: string): Promise<Omit<StorePageDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.changing(store.id, true, async (tx) => {
      const before = await this.find(tx, store.id, pageId);
      const title = tidyText(input.title, textOf(before.title));
      if (!title.en && !title.ar) throw refused("title", "required");
      // A public page keeps what publishing asked of it.
      if (before.publishedAt && !title[store.defaultLanguage]) throw refused("title", "required_while_published");
      const slug = input.slug ?? before.slug;
      if (slug !== before.slug) {
        if (before.firstPublishedAt) throw refused("slug", "fixed");
        if (!isCatalogSlug(slug)) throw refused("slug", "invalid");
        if (await tx.storePage.findFirst({ where: { storeId: store.id, slug, id: { not: pageId } }, select: { id: true } })) throw refused("slug", "taken");
      }
      const inMenu = input.inMenu ?? before.inMenu;
      if (inMenu && !before.inMenu && (await tx.storePage.count({ where: { storeId: store.id, inMenu: true } })) >= PAGE_LIMITS.inMenu) throw refused("inMenu", "too_many");
      const description = tidyText(input.description, textOf(before.description));
      return tx.storePage.update({ where: { id: pageId }, data: { title: { ...title }, description: { ...description }, slug, inMenu, listed: input.listed ?? before.listed, updatedAt: this.clock.now() }, select: pageSelect });
    });
    this.logger.info({ event: PagesEvent.saved, workspaceId, storeId: store.id, pageId, settings: Object.keys(input), actorId }, "Custom page's settings saved");
    return this.toDto(row, store.defaultLanguage);
  }

  /**
   * One language of the draft, from the editor. What is stored is what the cleaner built, and what
   * it left out is answered. Two people editing one page: the second to save is told to read it again.
   */
  async saveDraft(workspaceId: string, pageId: string, input: SavePageDraftDto, actorId: string): Promise<SavedPageDraftDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    if (!store.languages.includes(input.language)) throw refused("language", "not_a_store_language");
    const cleaned = cleanPage(input.html, input.css);
    if ("rule" in cleaned) {
      this.logger.warn({ event: PagesEvent.refused, workspaceId, storeId: store.id, pageId, reason: cleaned.rule, actorId }, "A custom page's draft was refused");
      throw refused("html", cleaned.rule);
    }
    // A video block names a ready video of this workspace (one the team made), now: nothing is saved with another file in its place.
    const videos = videosInPage(cleaned.body.tree);
    const ready = await this.files.videosAmong(workspaceId, videos);
    if (videos.some((id) => !ready.has(id))) {
      this.logger.warn({ event: PagesEvent.refused, workspaceId, storeId: store.id, pageId, reason: "not_a_video", actorId }, "A custom page's draft was refused");
      throw refused("html", "not_a_video");
    }
    await this.files.keepAmong(workspaceId, [...picturesInPage(cleaned.body.tree), ...videos], actorId);
    // Visitors see nothing of a draft, so the store's pages are not told.
    const row = await this.changing(store.id, false, async (tx) => {
      const before = await this.find(tx, store.id, pageId);
      if (before.revision !== input.revision) throw pageChanged();
      const draft = { ...bodiesOf(before.draft), [input.language]: cleaned.body };
      return tx.storePage.update({ where: { id: pageId }, data: { draft: draft as unknown as Prisma.InputJsonObject, revision: { increment: 1 }, updatedAt: this.clock.now() }, select: pageSelect });
    });
    this.logger.info({ event: PagesEvent.drafted, workspaceId, storeId: store.id, pageId, language: input.language, removed: cleaned.removed.length, actorId }, "Custom page's draft saved");
    return { revision: row.revision, state: pageStateOf(row), removed: cleaned.removed, source: { html: pageHtml(cleaned.body.tree), css: cleaned.body.css }, missing: this.toDto(row, store.defaultLanguage).missing };
  }

  /**
   * The whole draft replaced at once with bodies the cleaner built: the Web designer's page, or
   * the draft it replaced put back. `revision`: refused with `page_changed` when the page is no longer at it.
   */
  async putDraft(workspaceId: string, pageId: string, change: (before: PageBodies) => PageBodies, revision?: number): Promise<{ before: PageBodies; revision: number }> {
    const store = await this.catalogs.storeOf(workspaceId);
    return this.changing(store.id, false, async (tx) => {
      const row = await this.find(tx, store.id, pageId);
      if (revision !== undefined && row.revision !== revision) throw pageChanged();
      const before = bodiesOf(row.draft);
      const saved = await tx.storePage.update({ where: { id: pageId }, data: { draft: change(before) as unknown as Prisma.InputJsonObject, revision: { increment: 1 }, updatedAt: this.clock.now() }, select: { revision: true } });
      return { before, revision: saved.revision };
    });
  }

  /** Visitors get the draft as it is now. `revision`: what the person saw when they approved it. */
  async publish(workspaceId: string, pageId: string, revision: number, actorId: string): Promise<Omit<StorePageDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.changing(store.id, true, async (tx) => {
      const before = await this.find(tx, store.id, pageId);
      if (before.revision !== revision) throw pageChanged();
      const missing = missingToPublish({ title: textOf(before.title), bodies: bodiesOf(before.draft) }, store.defaultLanguage);
      if (missing.length > 0) throw pageNotReady(missing);
      const now = this.clock.now();
      const saved = await tx.storePage.update({
        where: { id: pageId },
        data: { live: before.draft as Prisma.InputJsonObject, liveRevision: before.revision, publishedAt: before.publishedAt ?? now, firstPublishedAt: before.firstPublishedAt ?? now, updatedAt: now },
        select: pageSelect,
      });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.pagePublished, target: { type: AuditTarget.storePage, id: pageId }, before: { state: pageStateOf(before) }, after: { state: "public", workspaceId, slug: saved.slug } }, tx);
      return saved;
    });
    this.logger.info({ event: PagesEvent.published, workspaceId, storeId: store.id, pageId, revision, actorId }, "Custom page published");
    return this.toDto(row, store.defaultLanguage);
  }

  /** Off the store; the draft stays. A page that is not public answers as it is. */
  async unpublish(workspaceId: string, pageId: string, actorId: string): Promise<Omit<StorePageDto, "canEdit">> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.changing(store.id, true, async (tx) => {
      const before = await this.find(tx, store.id, pageId);
      if (!before.publishedAt) return before;
      const saved = await tx.storePage.update({ where: { id: pageId }, data: { live: Prisma.DbNull, liveRevision: null, publishedAt: null, updatedAt: this.clock.now() }, select: pageSelect });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.pageUnpublished, target: { type: AuditTarget.storePage, id: pageId }, before: { state: pageStateOf(before) }, after: { state: "draft", workspaceId } }, tx);
      return saved;
    });
    this.logger.info({ event: PagesEvent.unpublished, workspaceId, storeId: store.id, pageId, actorId }, "Custom page taken off the store");
    return this.toDto(row, store.defaultLanguage);
  }

  async remove(workspaceId: string, pageId: string, actorId: string | null): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.changing(store.id, true, async (tx) => {
      const before = await this.find(tx, store.id, pageId);
      await tx.storePage.delete({ where: { id: pageId } });
      await this.audit.record({ actor: actorOf(actorId), action: AuditAction.pageDeleted, target: { type: AuditTarget.storePage, id: pageId }, before: { workspaceId, slug: before.slug, state: pageStateOf(before) } }, tx);
    });
    this.logger.info({ event: PagesEvent.deleted, workspaceId, storeId: store.id, pageId, actorId }, "Custom page deleted");
  }

  /**
   * A change under a lock on the store, so its limits and two saves at once are counted right.
   * `visible`: a visitor may see it, so a public store's pages are drawn again.
   */
  private async changing<T>(storeId: string, visible: boolean, change: (tx: Tx) => Promise<T>): Promise<T> {
    const { result, owed } = await this.prisma.$transaction(async (tx) => {
      const [store] = await tx.$queryRaw<Array<{ slug: string | null; published: boolean }>>`SELECT slug, published_at IS NOT NULL AS published FROM stores WHERE id = ${storeId}::uuid FOR UPDATE`;
      const done = await change(tx);
      return { result: done, owed: visible && store?.published ? await this.changes.write(tx, storeId, { slugs: [store.slug], pictures: true }) : null };
    });
    // Not waited for, and never throws.
    void this.changes.send([owed]);
    return result;
  }

  private async find(tx: Tx, storeId: string, pageId: string): Promise<Row> {
    const row = await tx.storePage.findFirst({ where: { id: pageId, storeId }, select: pageSelect });
    if (!row) throw pageNotFound();
    return row;
  }

  private toDto(row: Row, defaultLanguage: Language): Omit<StorePageDto, "canEdit"> {
    const bodies = bodiesOf(row.draft);
    const source = (language: Language) => {
      const body = bodies[language];
      return body ? { html: pageHtml(body.tree), css: body.css } : null;
    };
    return {
      ...summaryOf(row),
      description: textOf(row.description),
      slugOpen: row.firstPublishedAt === null,
      draft: { en: source("en"), ar: source("ar") },
      revision: row.revision,
      missing: missingToPublish({ title: textOf(row.title), bodies }, defaultLanguage),
    };
  }
}
