import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { ContentEvent } from "../domain/content.events";
import { type DeployLandingJob, LANDING_DEPLOY_QUEUE } from "../domain/landing-deploys";
import { DeployHookError, LandingDeployHook } from "./landing-deploy-hook";

/**
 * Calls the landing revalidate endpoint for one LandingDeploy row. Safe to run twice: a deploy
 * already done is left alone. A failed call is retried with backoff (QueueModule); after
 * the last attempt the deploy is marked failed and the admin can retry it.
 */
@Processor(LANDING_DEPLOY_QUEUE)
export class DeployLandingProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hook: LandingDeployHook,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(DeployLandingProcessor.name);
  }

  async process(job: Job<DeployLandingJob>): Promise<void> {
    const { deployId, requestId } = job.data;
    const log = { deployId, requestId, jobId: job.id };
    const deploy = await this.prisma.landingDeploy.findUnique({ where: { id: deployId } });
    if (!deploy || deploy.status === "succeeded" || deploy.status === "skipped") return;

    const attempt = deploy.attempts + 1;
    await this.prisma.landingDeploy.update({ where: { id: deployId }, data: { status: "running", attempts: attempt } });

    if (!this.hook.configured) {
      await this.prisma.landingDeploy.update({ where: { id: deployId }, data: { status: "skipped", finishedAt: this.clock.now() } });
      this.logger.info({ ...log, event: ContentEvent.deploySkipped }, "Landing refresh skipped: no revalidate URL configured");
      return;
    }

    const started = this.clock.now().getTime();
    try {
      await this.hook.trigger();
    } catch (error) {
      const errorCode = error instanceof DeployHookError ? error.errorCode : "hook_error";
      const durationMs = this.clock.now().getTime() - started;
      const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      await this.prisma.landingDeploy.update({
        where: { id: deployId },
        data: final ? { status: "failed", errorCode, finishedAt: this.clock.now() } : { status: "queued", errorCode },
      });
      if (final) {
        this.logger.error({ ...log, event: ContentEvent.deployFailed, attempt, errorCode, durationMs }, "Landing refresh failed");
      } else {
        this.logger.warn({ ...log, event: ContentEvent.deployRetrying, attempt, errorCode, durationMs }, "Landing revalidate failed, retrying");
      }
      throw error;
    }

    const durationMs = this.clock.now().getTime() - started;
    await this.prisma.landingDeploy.update({ where: { id: deployId }, data: { status: "succeeded", errorCode: null, finishedAt: this.clock.now() } });
    this.logger.info({ ...log, event: ContentEvent.deploySucceeded, attempt, durationMs }, "Landing revalidated");
  }
}
