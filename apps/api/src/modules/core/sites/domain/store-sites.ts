import { COUNTRY } from "@orvistra/content";
import { Injectable } from "@nestjs/common";
import { type BusinessContact, applyChanges, modelsIn, NEUTRAL, picturesIn, resolveTheme, SITE_KEY, type StoreFacts, themeSchema, videosIn, withValue } from "@orvistra/templates";
import { Prisma } from "@/generated/prisma/client";
import { PinoLogger } from "nestjs-pino";
import { PrismaService } from "@/infra/database/prisma.service";
import { Clock } from "@/infra/clock/clock";
import { BrandKits, FONT_CHOICES } from "@/modules/core/brand/brand.module";
import { Briefs, BusinessDetails } from "@/modules/core/brief/brief.module";
import { Files, logoToShow, type OpenedFile } from "@/modules/core/files/files.module";
import { settingsRefused, siteOutOfDate, storeNotFound, storeNotSetUp } from "./errors";
import type { StoreSiteDto } from "./site.dto";
import type { SaveStoreSiteDto, StoreSiteEditorDto } from "./site-editor.dto";
import { StoreChanges } from "./store-changes";
import { colorsByRole, settingsOf, templateOf } from "./site-rules";
import { apart, withSite } from "./site-content";
import { SitesEvent } from "./sites.events";
import { type StoreLanguage, STORE_LANGUAGES } from "./sites.dto";
import type { StoreScope } from "./store-scope";
import { planSync, RECIPE, wantedPictures } from "./public-picture-rules";
import { StorePictureSources } from "./store-picture-sources";
import type { StorePictureDto, StoreVideoDto } from "./site.dto";
import { StorePictureRequests } from "./store-picture-requests";

const storeSelect = { id: true, workspaceId: true, slug: true, languages: true, defaultLanguage: true, templateKey: true, siteContent: true, updatedAt: true } as const;

type StoreRow = Prisma.StoreGetPayload<{ select: typeof storeSelect }>;

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isLanguage = (value: string): value is StoreLanguage => (STORE_LANGUAGES as readonly string[]).includes(value);

/**
 * A store's site (docs/features/sites/templates.md): its template, that template's settings, and
 * the store's facts. The facts are read where they already live (the brief, the brand kit, the
 * workspace's files) each time, never copied into the store, so a change there shows on the site.
 */
@Injectable()
export class StoreSites {
  constructor(
    private readonly prisma: PrismaService,
    private readonly briefs: Briefs,
    private readonly details: BusinessDetails,
    private readonly brands: BrandKits,
    private readonly files: Files,
    private readonly changes: StoreChanges,
    private readonly pictureRequests: StorePictureRequests,
    private readonly sources: StorePictureSources,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreSites.name);
  }

  /**
   * Everything the stores app needs to draw any page of the request's store. Each picture names
   * its public copies when they are made (sites/pictures.md); when they are not what the store
   * shows now (a logo changed in the brand kit, a job that was lost), the worker is asked again.
   */
  async site(scope: StoreScope): Promise<StoreSiteDto> {
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { ...storeSelect, publishedAt: true, suspendedAt: true } });
    if (!store?.slug) throw storeNotFound();
    const site = await this.build(store);
    const rows = await this.prisma.storePublicPicture.findMany({ where: { storeId: store.id }, select: { fileId: true, version: true, names: true } });
    const plan = planSync(wantedPictures(this.shown(store, site)), rows);
    // Only what is missing is asked for here: rows this page does not name may be another source's (the catalog's), and every change that takes a picture off a page asks for a sync itself.
    if (plan.make.length > 0) void this.pictureRequests.sync(store.id);
    // Only copies of the version wanted now: a logo on yesterday's background is not offered.
    const stale = new Set(plan.make.map((picture) => picture.fileId));
    const pictures = { ...site.pictures };
    const videos = { ...site.videos };
    for (const row of rows) {
      if (stale.has(row.fileId)) continue;
      const copies = { version: row.version, names: row.names };
      if (Object.hasOwn(pictures, row.fileId)) pictures[row.fileId] = { ...pictures[row.fileId]!, copies };
      // A video's copies are the file itself and its poster's widths (sites/pictures.md, "Videos").
      if (Object.hasOwn(videos, row.fileId)) videos[row.fileId] = { ...videos[row.fileId]!, copies };
    }
    return { ...site, pictures, videos };
  }

  /** What a store shows now, for the worker that makes its public copies. */
  async shownPictures(storeId: string): Promise<ReturnType<StoreSites["shown"]>> {
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { ...storeSelect, publishedAt: true, suspendedAt: true } });
    if (!store?.slug) return { public: false, shown: [], mainLogo: null, background: NEUTRAL.background };
    const own = this.shown(store, await this.build(store));
    // What other modules show on this store's pages (the catalog's product pictures) gets copies too.
    return own.public ? { ...own, shown: [...own.shown, ...(await this.sources.shown(storeId))] } : own;
  }

  /**
   * The size and the public copies of pictures another module shows on the request's store (a
   * product's): the same answer the site gives for its own. A file that is no ready picture of the
   * workspace is left out. A public store's picture with no copies yet is asked for.
   */
  async pictureFacts(scope: StoreScope, fileIds: readonly string[]): Promise<Record<string, StorePictureDto>> {
    const ids = [...new Set(fileIds)];
    if (ids.length === 0) return {};
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { id: true, workspaceId: true, publishedAt: true, suspendedAt: true } });
    if (!store) return {};
    const [sizes, rows] = await Promise.all([this.files.pictureSizes(store.workspaceId, ids), this.prisma.storePublicPicture.findMany({ where: { storeId: store.id, fileId: { in: ids }, version: RECIPE }, select: { fileId: true, version: true, names: true } })]);
    const copies = new Map(rows.map((row) => [row.fileId, { version: row.version, names: row.names }]));
    if (store.publishedAt && !store.suspendedAt && [...sizes.keys()].some((id) => !copies.has(id))) void this.pictureRequests.sync(store.id);
    return Object.fromEntries([...sizes].map(([id, size]) => [id, { ...size, ...(copies.has(id) ? { copies: copies.get(id)! } : {}) }]));
  }

  /**
   * The same for the videos another module shows on the request's store (a custom page's): each
   * one's size, length and poster, and its public copies. A file that is no ready video of the
   * workspace is left out. A public store's video with no copies yet is asked for.
   */
  async videoFacts(scope: StoreScope, fileIds: readonly string[]): Promise<Record<string, StoreVideoDto>> {
    const ids = [...new Set(fileIds)];
    if (ids.length === 0) return {};
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { id: true, workspaceId: true, publishedAt: true, suspendedAt: true } });
    if (!store) return {};
    const [facts, rows] = await Promise.all([this.files.videoFacts(store.workspaceId, ids), this.prisma.storePublicPicture.findMany({ where: { storeId: store.id, fileId: { in: ids }, version: RECIPE }, select: { fileId: true, version: true, names: true } })]);
    const copies = new Map(rows.map((row) => [row.fileId, { version: row.version, names: row.names }]));
    if (store.publishedAt && !store.suspendedAt && [...facts.keys()].some((id) => !copies.has(id))) void this.pictureRequests.sync(store.id);
    return Object.fromEntries([...facts].map(([id, video]) => [id, { ...video, ...(copies.has(id) ? { copies: copies.get(id)! } : {}) }]));
  }

  private shown(store: { publishedAt: Date | null; suspendedAt: Date | null; templateKey: string }, site: StoreSiteDto): { public: boolean; shown: string[]; mainLogo: string | null; background: string } {
    const theme = themeSchema.safeParse((site.settings as { theme?: unknown }).theme);
    const background = resolveTheme(theme.success ? theme.data : themeSchema.parse({}), site.facts).colors.background;
    return { public: store.publishedAt !== null && store.suspendedAt === null, shown: [...Object.keys(site.pictures), ...Object.keys(site.videos)], mainLogo: site.facts.logo.main, background };
  }

  /** The same, for the dashboard's editor (docs/features/sites/editor.md), with the fonts a font setting offers. */
  async forEditor(workspaceId: string): Promise<Omit<StoreSiteEditorDto, "canEdit">> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: storeSelect });
    if (!store?.slug) throw storeNotSetUp();
    return { ...(await this.build(store)), fontChoices: [...FONT_CHOICES] };
  }

  /**
   * Changes some of the site's settings (docs/features/sites/editor.md). There is no draft: what
   * is saved is the store's, and a public store shows it within seconds. The changes are applied
   * to the settings as they are now, under a lock on the store, so two people editing different
   * settings both keep their change; the whole is checked by the template's schema, and nothing
   * is saved when any change is refused.
   */
  async save(workspaceId: string, input: SaveStoreSiteDto, actorId: string | null): Promise<Omit<StoreSiteEditorDto, "canEdit">> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { ...storeSelect, publishedAt: true, suspendedAt: true } });
    if (!store?.slug) throw storeNotSetUp();
    const template = templateOf(store.templateKey);
    // An editor left open across a release, or showing another template: it reads the site again.
    if (input.template !== template.key || input.version !== template.version) throw siteOutOfDate();

    // A picture setting names a file: it must be a ready picture of this workspace, now.
    const named = Object.entries(input.changes).map(([path, value]) => ({ path, ids: picturesIn(template, withValue({}, path, value)) }));
    const ready = await this.files.picturesAmong(workspaceId, [...new Set(named.flatMap((change) => change.ids))]);
    const notPictures = named.filter((change) => change.ids.some((id) => !ready.has(id)));
    // A model setting names a ready 3D model of this workspace, now.
    const namedModels = Object.entries(input.changes).map(([path, value]) => ({ path, ids: modelsIn(template, withValue({}, path, value)) }));
    const models = await this.files.modelsAmong(workspaceId, [...new Set(namedModels.flatMap((change) => change.ids))]);
    const notModels = namedModels.filter((change) => change.ids.some((id) => !models.has(id)));
    // A video setting names a ready video of this workspace (one the team made), now.
    const namedVideos = Object.entries(input.changes).map(([path, value]) => ({ path, ids: videosIn(template, withValue({}, path, value)) }));
    // What is no id at all (an address) is asked of nothing: it is no video.
    const videos = await this.files.videosAmong(workspaceId, [...new Set(namedVideos.flatMap((change) => change.ids))].filter((id) => FILE_ID.test(id)));
    const notVideos = namedVideos.filter((change) => change.ids.some((id) => !videos.has(id)));
    const refused = [...notPictures.map(({ path }) => ({ path, rule: "not_a_picture" })), ...notModels.map(({ path }) => ({ path, rule: "not_a_model" })), ...notVideos.map(({ path }) => ({ path, rule: "not_a_video" }))];
    if (refused.length > 0) throw settingsRefused(refused);
    await this.files.keepAmong(workspaceId, [...ready, ...models, ...videos], actorId);

    const now = this.clock.now();
    const owed = await this.prisma.$transaction(async (tx) => {
      // The store's own content is read under the lock too: two saves never write over each other.
      const [locked] = await tx.$queryRaw<Array<{ site_content: unknown }>>`SELECT site_content FROM stores WHERE id = ${store.id}::uuid FOR UPDATE`;
      const saved = await tx.storeTemplateSettings.findUnique({ where: { storeId_templateKey: { storeId: store.id, templateKey: template.key } }, select: { settings: true, version: true } });
      // Saved settings nobody can read are replaced by the defaults with this change: the editor showed the defaults.
      const result = applyChanges(template, withSite(settingsOf(template, saved).settings, locked?.site_content), input.changes);
      if ("problems" in result) throw settingsRefused(result.problems);
      const { site, own } = apart(result.settings as Record<string, unknown>);
      const data = { version: template.version, settings: own as Prisma.InputJsonObject, updatedAt: now, updatedById: actorId };
      await tx.storeTemplateSettings.upsert({ where: { storeId_templateKey: { storeId: store.id, templateKey: template.key } }, create: { storeId: store.id, templateKey: template.key, ...data }, update: data });
      if (Object.keys(input.changes).some((path) => path.startsWith(`${SITE_KEY}.`))) await tx.store.update({ where: { id: store.id }, data: { siteContent: site as Prisma.InputJsonObject, updatedAt: now } });
      // A public store's pages are drawn again, and a picture put on them or taken off gets or loses its public copies.
      return store.publishedAt ? this.changes.write(tx, store.id, { slugs: [store.slug], pictures: true }) : null;
    });
    // Which settings, never what they say.
    this.logger.info({ event: SitesEvent.siteSaved, workspaceId, storeId: store.id, actorId, template: template.key, settings: Object.keys(input.changes) }, "Store site saved");
    // Not waited for: the editor saves as the person types. Never throws.
    void this.changes.send([owed]);
    return this.forEditor(workspaceId);
  }

  private async build(store: StoreRow): Promise<StoreSiteDto> {
    const template = templateOf(store.templateKey);
    const saved = await this.prisma.storeTemplateSettings.findUnique({ where: { storeId_templateKey: { storeId: store.id, templateKey: template.key } }, select: { settings: true, version: true, updatedAt: true } });
    const read = settingsOf(template, saved);
    const { unreadable } = read;
    const settings = withSite(read.settings, store.siteContent);
    // The page still shows (the defaults); this says which store's settings need a look. No content in the log.
    if (unreadable) this.logger.warn({ event: SitesEvent.settingsUnreadable, storeId: store.id, template: template.key, version: saved?.version }, "A store's saved settings could not be read");

    const [brief, brand, logos, contact] = await Promise.all([this.briefs.get(store.workspaceId), this.brands.facts(store.workspaceId), this.files.logos(store.workspaceId), this.details.public(store.workspaceId)]);
    const languages = store.languages.filter(isLanguage);
    const facts: StoreFacts & { contact: BusinessContact } = {
      name: brief.brandName,
      offer: brief.business?.offer.trim() || null,
      // Until the brand has its main logo, the uploaded one is shown in its place.
      logo: { main: logoToShow(logos)?.id ?? null, dark: logos.dark?.id ?? null },
      colors: colorsByRole(brand.colors),
      fonts: { heading: brand.headingFont, body: brand.bodyFont },
      channels: (brief.channels?.items ?? []).map(({ channel, handle }) => ({ channel, handle })),
      country: COUNTRY,
      languages: languages.length > 0 ? languages : ["en"],
      defaultLanguage: store.defaultLanguage && isLanguage(store.defaultLanguage) ? store.defaultLanguage : (languages[0] ?? "en"),
      // Only what the business lets the public know (business-details.md): no address while it is private.
      contact,
    };
    // A proposal waiting for its answer (sites/fill.md) may name pictures the settings do not yet: listed too, so the preview can show it.
    const open = await this.prisma.storeSiteFill.findFirst({ where: { storeId: store.id, proposal: "open" }, select: { changes: true } });
    const proposed = open?.changes && typeof open.changes === "object" && !Array.isArray(open.changes) ? Object.entries(open.changes).flatMap(([path, value]) => picturesIn(template, withValue({}, path, value))) : [];
    const named = [...picturesIn(template, settings), ...proposed, facts.logo.main, facts.logo.dark].filter((id): id is string => id !== null);
    const [sizes, models, videos] = await Promise.all([this.files.pictureSizes(store.workspaceId, named), this.files.modelsAmong(store.workspaceId, modelsIn(template, settings)), this.files.videoFacts(store.workspaceId, videosIn(template, settings))]);
    const pictures = Object.fromEntries(sizes);
    const updatedAt = saved && saved.updatedAt > store.updatedAt ? saved.updatedAt : store.updatedAt;
    return { template: template.key, version: template.version, settings, facts, pictures, models: [...models], videos: Object.fromEntries(videos), updatedAt: updatedAt.toISOString() };
  }

  /**
   * One picture of the request's store, or null. Only a picture the store's pages show (its logos
   * and what its settings name, and what another module shows on its pages, such as a product's
   * pictures), or showed in a template it used before, which its owner can look at again: a
   * workspace's other files are never reached from a store. A video the store shows answers here
   * with its poster, the picture shown before it plays.
   */
  async picture(scope: StoreScope, fileId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { workspaceId: true } });
    if (!store) return null;
    const { pictures, models, videos } = await this.site(scope);
    // A 3D model its settings name is served the same way, as what it is.
    if (models.includes(fileId)) return this.files.modelBytes(store.workspaceId, fileId);
    if (!Object.hasOwn(pictures, fileId) && !Object.hasOwn(videos, fileId) && !(await this.sources.shows(scope.storeId, fileId)) && !(await this.inSavedTemplate(scope.storeId, fileId))) return null;
    return (await this.files.pictureBytes(store.workspaceId, fileId)) ?? this.files.videoPoster(store.workspaceId, fileId);
  }

  /**
   * One video of the request's store, to send as a stream, or null. Only a video the store shows:
   * one its settings name (in the template it uses, or in one it used before) or one another
   * module shows on its pages (a custom page's block). `range`: the request's `Range` header as it
   * was sent, read as the files' own route reads it; a part that is not in the file throws
   * RangeNotSatisfiable. A player asks for many parts of one video, so the site is not built for
   * each: only what names a video is read.
   */
  async video(scope: StoreScope, fileId: string, range?: string): Promise<OpenedFile | null> {
    const store = await this.prisma.store.findUnique({ where: { id: scope.storeId }, select: { workspaceId: true } });
    if (!store) return null;
    if (!(await this.inSavedTemplate(scope.storeId, fileId, "videos")) && !(await this.sources.shows(scope.storeId, fileId))) return null;
    // What a page names may be a picture, or a file that is gone: only a ready video is opened.
    if (!(await this.files.videosAmong(store.workspaceId, [fileId])).has(fileId)) return null;
    return this.files.open(store.workspaceId, fileId, undefined, range);
  }

  /** Whether the settings the store saved in any template name this file as a picture or a video's poster, or as a video (sites/templates.md, "Changing template"). */
  private async inSavedTemplate(storeId: string, fileId: string, as: "pictures" | "videos" = "pictures"): Promise<boolean> {
    const saved = await this.prisma.storeTemplateSettings.findMany({ where: { storeId }, select: { templateKey: true, settings: true, version: true } });
    return saved.some((row) => {
      const template = templateOf(row.templateKey);
      if (template.key !== row.templateKey) return false;
      const { settings } = settingsOf(template, row);
      return videosIn(template, settings).includes(fileId) || (as === "pictures" && picturesIn(template, settings).includes(fileId));
    });
  }
}
