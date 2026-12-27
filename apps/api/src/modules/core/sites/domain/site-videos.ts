import { Injectable } from "@nestjs/common";
import type { VideoSlot } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { VideoWork } from "@/modules/core/team/team.module";
import { type AskedVideo, askedVideos, filmAsk, type VideoError, videoErrorOf } from "./site-video-rules";
import { SitesEvent } from "./sites.events";
import { StoreProductPhotos } from "./store-product-photos";

/** The states in which a task is still on its way to a person: a film that has one is not asked for twice. */
const COMING = ["queued", "working", "changes_requested", "in_review"] as const;
/** How many of a store's runs that asked for films are read to know what its places wait on. */
const RUNS_READ = 10;

/**
 * The films a template is drawn around (docs/features/sites/fill.md, "The film"): the fill action
 * asks the Videographer for each, from the template's own plan and the photos of the store's
 * product, through the one ask every video goes through. Asking is quick: each film is a task of
 * its own that the worker makes after, charged apart, and put in its place once made
 * (site-film-placing.ts), on a public store once a person approves it. Nothing here waits for one.
 */
@Injectable()
export class SiteVideos {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: StoreProductPhotos,
    private readonly work: VideoWork,
    private readonly flags: FeatureFlags,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SiteVideos.name);
  }

  /**
   * The films a store's places still wait on, whichever run asked: the newest of each place, until
   * a person approved or discarded it. `failed` among them stopped and can be run again.
   */
  async waiting(storeId: string): Promise<Array<AskedVideo & { failed: boolean }>> {
    const runs = await this.prisma.storeSiteFill.findMany({ where: { storeId, withVideos: true }, orderBy: { createdAt: "desc" }, take: RUNS_READ, select: { videos: true } });
    const asked = runs.flatMap((run) => askedVideos(run.videos)).filter((video, at, all) => all.findIndex((each) => each.path === video.path) === at);
    if (asked.length === 0) return [];
    const open = await this.prisma.campaignTask.findMany({ where: { id: { in: asked.map((video) => video.taskId) }, status: { in: [...COMING, "failed"] } }, select: { id: true, status: true } });
    const status = new Map(open.map((task) => [task.id, task.status]));
    return asked.filter((video) => status.has(video.taskId)).map((video) => ({ ...video, failed: status.get(video.taskId) === "failed" }));
  }

  /** What the films are made with (the photos the person picked, else those of the store's product), or why none can be asked for now. */
  private async made(job: { workspaceId: string; storeId: string }, picked: readonly string[]): Promise<{ photos: readonly string[]; photosMax: number; error: null } | { photosMax: number; error: VideoError }> {
    if (!(await this.flags.isEnabled("ai_video"))) return { photosMax: 0, error: "ai_video_closed" };
    if (!(await this.flags.isEnabled("ai_media"))) return { photosMax: 0, error: "ai_media_closed" };
    const options = await this.work.options(job.workspaceId);
    if (!options.product.available) return { photosMax: 0, error: "ai_unavailable" };
    const photosMax = options.product.maxPhotos;
    if (picked.length > 0) return { photos: picked, photosMax, error: null };
    const product = await this.photos.of(job.storeId);
    if (!product || product.fileIds.length === 0) return { photosMax, error: "photo_missing" };
    return { photos: product.fileIds, photosMax, error: null };
  }

  /** The most these films may take, in credits, or why they would not be made. `picked`: how many photos the person picked. */
  async credits(job: { workspaceId: string; storeId: string }, slots: readonly VideoSlot[], picked: number): Promise<{ credits: number | null; photosMax: number; error: VideoError | null }> {
    if (slots.length === 0) return { credits: 0, photosMax: 0, error: null };
    const from = await this.made(job, []);
    const { photosMax } = from;
    if (from.error !== null && !(from.error === "photo_missing" && picked > 0)) return { credits: null, photosMax, error: from.error };
    const photos = Math.min(picked > 0 || from.error !== null ? picked : from.photos.length, photosMax);
    const parts = await Promise.all(slots.map((slot) => this.work.filmCredits(job.workspaceId, { shape: slot.plan.shape, moments: slot.plan.scenes.length, photos })));
    return parts.some((part) => part === null) ? { credits: null, photosMax, error: "ai_unavailable" } : { credits: parts.reduce<number>((sum, part) => sum + part!, 0), photosMax, error: null };
  }

  /** Asks for a film for each place. Never throws: what was asked, and why the rest was not. */
  async ask(job: { workspaceId: string; storeId: string; userId: string | null; fillId: string; photos: readonly string[] }, slots: readonly VideoSlot[]): Promise<{ videos: AskedVideo[]; error: VideoError | null }> {
    const videos: AskedVideo[] = [];
    try {
      // Nobody left to look at it: the person who asked was deleted meanwhile.
      if (!job.userId) return { videos, error: "failed" };
      const from = await this.made(job, job.photos);
      if (from.error !== null) return { videos, error: from.error };
      for (const slot of slots) {
        const task = await this.work.ask(job.workspaceId, job.userId, filmAsk(slot, from.photos, from.photosMax));
        videos.push({ path: slot.path, taskId: task.taskId });
      }
      this.logger.info({ event: SitesEvent.fillVideosAsked, workspaceId: job.workspaceId, storeId: job.storeId, fillId: job.fillId, videos: videos.length }, "Site fill: films asked for");
      return { videos, error: null };
    } catch (error) {
      if (!(error instanceof AppException)) this.logger.warn({ event: SitesEvent.fillFailed, fillId: job.fillId, part: "videos", err: error }, "Site fill: the films were not asked for");
      return { videos, error: videoErrorOf(error instanceof AppException ? error.errorCode : null) };
    }
  }
}
