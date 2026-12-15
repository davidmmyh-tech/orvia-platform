import { InjectQueue } from "@nestjs/bullmq";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { JobData } from "@/infra/queue/queue.module";
import { AuditAction, AuditLog, AuditTarget } from "@/infra/audit/audit.module";
import { ContentEvent } from "./content.events";
import { refreshInclude, type LandingRefreshDto, toLandingRefresh } from "./landing-refresh.dto";

/** Calls the landing revalidate endpoint (jobs/refresh-landing.processor.ts). */
export const LANDING_REFRESH_QUEUE = "content.refresh-landing";
/** The refreshes staff see. */
export const REFRESH_LIST_LIMIT = 20;

export type RefreshLandingJob = JobData<{ refreshId: string }>;

/**
 * Queues landing refreshes. Publishes close together collapse into one refresh: while a
 * refresh is still queued (not yet calling the hook), a new publish joins it, since the
 * build reads the content when it runs.
 */
@Injectable()
export class LandingRefreshes {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
    private readonly audit: AuditLog,
    @InjectQueue(LANDING_REFRESH_QUEUE) private readonly queue: Queue<RefreshLandingJob>,
  ) {
    this.logger.setContext(LandingRefreshes.name);
  }

  async request(actorId: string | null, requestId?: string): Promise<LandingRefreshDto> {
    const pending = await this.prisma.landingRefresh.findFirst({ where: { status: "queued" }, include: refreshInclude, orderBy: { requestedAt: "desc" } });
    if (pending) return toLandingRefresh(pending);

    const refresh = await this.prisma.landingRefresh.create({
      data: { requestedAt: this.clock.now(), requestedById: actorId },
      include: refreshInclude,
    });
    await this.enqueue(refresh.id, refresh.id, requestId);
    this.logger.info({ event: ContentEvent.refreshQueued, refreshId: refresh.id, actorId }, "Landing refresh queued");
    return toLandingRefresh(refresh);
  }

  /** The latest refreshes, newest first. */
  async latest(): Promise<LandingRefreshDto[]> {
    const refreshes = await this.prisma.landingRefresh.findMany({ include: refreshInclude, orderBy: { requestedAt: "desc" }, take: REFRESH_LIST_LIMIT });
    return refreshes.map(toLandingRefresh);
  }

  /** Puts a failed refresh back in the queue, with a fresh set of attempts. Only a failed one: `content_refresh_not_failed` otherwise. */
  async retry(refreshId: string, actorId: string, requestId?: string): Promise<LandingRefreshDto> {
    const { count } = await this.prisma.landingRefresh.updateMany({
      where: { id: refreshId, status: "failed" },
      data: { status: "queued", attempts: 0, errorCode: null, finishedAt: null },
    });
    if (count === 0) {
      const exists = await this.prisma.landingRefresh.count({ where: { id: refreshId } });
      if (!exists) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Refresh not found");
      throw new AppException(ErrorCode.content_refresh_not_failed, HttpStatus.CONFLICT, "Only a failed refresh can be retried");
    }
    await this.audit.record({
      actor: { type: "staff", id: actorId },
      action: AuditAction.contentRefreshRetried,
      target: { type: AuditTarget.landingRefresh, id: refreshId },
      before: { status: "failed" },
      after: { status: "queued" },
    });
    // The failed job is kept for inspection under the refresh's id, so the retry is a new job.
    await this.enqueue(refreshId, `${refreshId}-retry-${this.clock.now().getTime()}`, requestId);
    this.logger.info({ event: ContentEvent.refreshRetried, refreshId, actorId }, "Landing refresh retried");
    const refresh = await this.prisma.landingRefresh.findUniqueOrThrow({ where: { id: refreshId }, include: refreshInclude });
    return toLandingRefresh(refresh);
  }

  private async enqueue(refreshId: string, jobId: string, requestId?: string): Promise<void> {
    await this.queue.add("refresh", { refreshId, requestId }, { jobId });
  }
}
