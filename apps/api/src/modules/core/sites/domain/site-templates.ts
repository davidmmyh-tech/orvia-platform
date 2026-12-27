import { Injectable } from "@nestjs/common";
import { isPrivateTemplate, modelsIn, picturesIn, videosIn, type TemplateDefinition, type TemplateKey, templates } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { AppConfig } from "@/config/app-config";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files, logoToShow } from "@/modules/core/files/files.module";
import { fillRunning, notChoosable, proposalOpen, storeNotSetUp } from "./errors";
import { apart, withSite } from "./site-content";
import { FILL_RUNNING, isLost } from "./site-fill-rules";
import { choosableTemplates, settingsIn, settingsOf, templateOf } from "./site-rules";
import type { SiteTemplatesDto } from "./site-templates.dto";
import { SitesEvent } from "./sites.events";
import { demoUrl } from "./slug-rules";
import { StoreChanges } from "./store-changes";
import { TemplateGrants } from "./template-grants";

type Definition = TemplateDefinition<Record<string, unknown>>;
type Saved = { templateKey: string; settings: unknown; version: number };

/**
 * Choosing a store's template (docs/features/sites/templates.md, "Changing template"): what the
 * store would look like in each, and the change. Each template keeps its own settings, so going
 * back finds the site as it was left; the store's own content and its pages are no template's.
 */
@Injectable()
export class SiteTemplates {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: Files,
    private readonly changes: StoreChanges,
    private readonly grants: TemplateGrants,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SiteTemplates.name);
  }

  /** Every template the store may choose, with the settings and the pictures its pages would show in it. Nothing is saved. */
  async list(workspaceId: string): Promise<Omit<SiteTemplatesDto, "canEdit">> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { slug: true, templateKey: true, siteContent: true, publishedAt: true, suspendedAt: true, workspace: { select: { accountId: true } }, templateSettings: { select: { templateKey: true, settings: true, version: true } } } });
    if (!store?.slug) throw storeNotSetUp();
    const offered = this.offered(store.templateKey, store.templateSettings, await this.grants.of(store.workspace.accountId));
    const logos = await this.files.logos(workspaceId);
    const logoIds = [logoToShow(logos)?.id, logos.dark?.id].filter((id): id is string => id !== undefined);
    const named = offered.map(({ template, settings }) => [...picturesIn(template, settings), ...logoIds]);
    const [sizes, models, videos] = await Promise.all([
      this.files.pictureSizes(workspaceId, [...new Set(named.flat())]),
      this.files.modelsAmong(workspaceId, [...new Set(offered.flatMap(({ template, settings }) => modelsIn(template, settings)))]),
      this.files.videoFacts(workspaceId, [...new Set(offered.flatMap(({ template, settings }) => videosIn(template, settings)))]),
    ]);
    return {
      current: templateOf(store.templateKey).key,
      public: store.publishedAt !== null && store.suspendedAt === null,
      templates: offered.map(({ template, settings }, index) => ({
        key: template.key,
        version: template.version,
        saved: store.templateSettings.some((row) => row.templateKey === template.key),
        settings: withSite(settings, store.siteContent),
        pictures: Object.fromEntries(named[index]!.flatMap((id) => (sizes.has(id) ? [[id, sizes.get(id)!]] : []))),
        models: modelsIn(template, settings).filter((id) => models.has(id)),
        videos: Object.fromEntries(videosIn(template, settings).flatMap((id) => (videos.has(id) ? [[id, videos.get(id)!]] : []))),
        // A design made for this account has no public sample store (custom-designs.md).
        demo: isPrivateTemplate(template.key as TemplateKey) ? null : demoUrl(template.key, this.config.get("STORES_DOMAIN"), this.config.get("STORES_PREVIEW_URL")),
      })),
    };
  }

  /**
   * Gives the store another template: at once for a public store. The first time, what it starts
   * with is saved as that template's own settings; the ones of the template it leaves stay.
   * Refused while the Web designer is writing the site, and while a proposal waits: both are for
   * the template the store has. Choosing the one it has changes nothing.
   */
  async choose(workspaceId: string, key: string, actorId: string): Promise<Omit<SiteTemplatesDto, "canEdit">> {
    const now = this.clock.now();
    const done = await this.prisma.$transaction(async (tx) => {
      // The same lock as an edit's: one that is being saved is in the settings read here.
      await tx.$queryRaw`SELECT id FROM stores WHERE workspace_id = ${workspaceId}::uuid FOR UPDATE`;
      const store = await tx.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, templateKey: true, publishedAt: true, workspace: { select: { accountId: true } }, templateSettings: { select: { templateKey: true, settings: true, version: true } } } });
      if (!store?.slug) throw storeNotSetUp();
      const from = templateOf(store.templateKey);
      if (from.key === key) return null;
      const running = await tx.storeSiteFill.findFirst({ where: { storeId: store.id, status: { in: [...FILL_RUNNING] } }, select: { status: true, createdAt: true } });
      if (running && !isLost(running.status, running.createdAt, now)) throw fillRunning();
      if ((await tx.storeSiteFill.count({ where: { storeId: store.id, proposal: "open" } })) > 0) throw proposalOpen();

      const chosen = this.offered(store.templateKey, store.templateSettings, await this.grants.of(store.workspace.accountId, tx)).find(({ template }) => template.key === key);
      if (!chosen) throw notChoosable();
      if (!store.templateSettings.some((saved) => saved.templateKey === key))
        await tx.storeTemplateSettings.create({ data: { storeId: store.id, templateKey: key, version: chosen.template.version, settings: apart(chosen.settings).own as Prisma.InputJsonObject, updatedAt: now, updatedById: actorId } });
      await tx.store.update({ where: { id: store.id }, data: { templateKey: key, updatedAt: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storeTemplateChanged, target: { type: AuditTarget.store, id: store.id }, before: { template: from.key }, after: { template: key, workspaceId, accountId: store.workspace.accountId } }, tx);
      // A public store's pages are drawn again, and the pictures they show now get their public copies.
      return { storeId: store.id, from: from.key, owed: store.publishedAt ? await this.changes.write(tx, store.id, { slugs: [store.slug], pictures: true }) : null };
    });
    if (done) {
      this.logger.info({ event: SitesEvent.templateChanged, workspaceId, storeId: done.storeId, actorId, from: done.from, to: key }, "Store template changed");
      await this.changes.send([done.owed]);
    }
    return this.list(workspaceId);
  }

  /**
   * Each template the store may choose, with the settings it has or would start with there. The one
   * it uses is always among them, a design whose grant was taken back included: it keeps it until it
   * chooses another, and cannot come back to it.
   */
  private offered(currentKey: string, saved: readonly Saved[], granted: readonly string[]): Array<{ template: Definition; settings: Record<string, unknown> }> {
    const savedIn = (key: string) => saved.find((row) => row.templateKey === key) ?? null;
    const current = templateOf(currentKey);
    const now = { template: current, settings: settingsOf(current, savedIn(current.key)).settings };
    const keys = choosableTemplates(granted);
    if (!keys.includes(current.key as TemplateKey)) keys.unshift(current.key as TemplateKey);
    return keys.map((key) => {
      const template = templates[key] as unknown as Definition;
      return { template, settings: settingsIn(template, savedIn(key), now) };
    });
  }
}
