import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { PrismaService } from "@/infra/database/prisma.service";
import { type MadeVideo, MadeVideos, Tasks } from "@/modules/core/team/team.module";
import { templateOf } from "./site-rules";
import { askedVideos } from "./site-video-rules";
import { SitesEvent } from "./sites.events";
import { StoreSites } from "./store-sites";

/**
 * Puts a film the fill action asked for in its place as soon as it is made (docs/features/sites/
 * fill.md, "The film"): on a store that is a draft and still in that template it is approved by
 * itself and saved. On a public store nothing changes before a person approves it, as with all
 * the team drafts there, so the film stays in review. Never throws: what could not be placed
 * waits for a person in the same way.
 */
@Injectable()
export class SiteFilmPlacing implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly made: MadeVideos,
    private readonly tasks: Tasks,
    private readonly sites: StoreSites,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SiteFilmPlacing.name);
  }

  onModuleInit(): void {
    this.made.register((video) => this.place(video));
  }

  private async place(video: MadeVideo): Promise<void> {
    const { taskId, workspaceId } = video;
    try {
      const fill = await this.prisma.storeSiteFill.findFirst({
        where: { withVideos: true, store: { workspaceId }, videos: { array_contains: [{ taskId }] } },
        select: { templateKey: true, videos: true, requestedById: true, store: { select: { id: true, templateKey: true, publishedAt: true } } },
      });
      const path = askedVideos(fill?.videos).find((asked) => asked.taskId === taskId)?.path;
      if (!fill || !path || !fill.requestedById || fill.store.publishedAt !== null || fill.store.templateKey !== fill.templateKey) return;
      // Approving keeps its file; refused (storage full), it stays in review.
      if (!(await this.tasks.approveByItself({ id: taskId, workspaceId, accountId: video.accountId, campaignId: null, role: "video" }, fill.requestedById))) return;
      const template = templateOf(fill.templateKey);
      await this.sites.save(workspaceId, { template: template.key, version: template.version, changes: { [path]: video.fileId } }, fill.requestedById);
      this.logger.info({ event: SitesEvent.fillFilmPlaced, workspaceId, storeId: fill.store.id, taskId }, "Site fill: a film was put in its place");
    } catch (error) {
      this.logger.warn({ event: SitesEvent.fillFailed, workspaceId, taskId, part: "film", err: error }, "Site fill: a film was not put in its place");
    }
  }
}
