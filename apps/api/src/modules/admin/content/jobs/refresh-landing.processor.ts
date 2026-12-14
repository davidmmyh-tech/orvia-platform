import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { ContentEvent } from "../domain/content.events";
import { type RefreshLandingJob, LANDING_REFRESH_QUEUE } from "../domain/landing-refreshes";
import { RefreshHookError, LandingRefreshHook } from "./landing-refresh-hook";

/**
 * Calls the landing revalidate endpoint for one LandingRefresh row. Safe to run twice: a refresh
 * already done is left alone. A failed call is retried with backoff (QueueModule); after
 * the last attempt the refresh is marked failed and the admin can retry it.
 */
@Processor(LANDING_REFRESH_QUEUE)
export class RefreshLandingProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hook: LandingRefreshHook,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(RefreshLandingProcessor.name);
  }

  async process(job: Job<RefreshLandingJob>): Promise<void> {
    const { refreshId, requestId } = job.data;
    const log = { refreshId, requestId, jobId: job.id };
    const refresh = await this.prisma.landingRefresh.findUnique({ where: { id: refreshId } });
    if (!refresh || refresh.status === "succeeded" || refresh.status === "skipped") return;

    const attempt = refresh.attempts + 1;
    await this.prisma.landingRefresh.update({ where: { id: refreshId }, data: { status: "running", attempts: attempt } });

    if (!this.hook.configured) {
      await this.prisma.landingRefresh.update({ where: { id: refreshId }, data: { status: "skipped", finishedAt: this.clock.now() } });
      this.logger.info({ ...log, event: ContentEvent.refreshSkipped }, "Landing refresh skipped: no revalidate URL configured");
      return;
    }

    const started = this.clock.now().getTime();
    try {
      await this.hook.trigger();
    } catch (error) {
      const errorCode = error instanceof RefreshHookError ? error.errorCode : "hook_error";
      const durationMs = this.clock.now().getTime() - started;
      const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      await this.prisma.landingRefresh.update({
        where: { id: refreshId },
        data: final ? { status: "failed", errorCode, finishedAt: this.clock.now() } : { status: "queued", errorCode },
      });
      if (final) {
        this.logger.error({ ...log, event: ContentEvent.refreshFailed, attempt, errorCode, durationMs }, "Landing refresh failed");
      } else {
        this.logger.warn({ ...log, event: ContentEvent.refreshRetrying, attempt, errorCode, durationMs }, "Landing revalidate failed, retrying");
      }
      throw error;
    }

    const durationMs = this.clock.now().getTime() - started;
    await this.prisma.landingRefresh.update({ where: { id: refreshId }, data: { status: "succeeded", errorCode: null, finishedAt: this.clock.now() } });
    this.logger.info({ ...log, event: ContentEvent.refreshSucceeded, attempt, durationMs }, "Landing revalidated");
  }
}
