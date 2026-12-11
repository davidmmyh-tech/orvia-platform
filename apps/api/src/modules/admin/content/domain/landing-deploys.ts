import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import type { JobData } from "../../../../infra/queue/queue.module";
import { AuditAction, AuditLog, AuditTarget } from "../../../../infra/audit/audit.module";
import { ContentEvent } from "./content.events";
import { deployInclude, type LandingDeployDto, toLandingDeploy } from "./landing-deploy.dto";

/** Calls the landing revalidate endpoint (jobs/deploy-landing.processor.ts). */
export const LANDING_DEPLOY_QUEUE = "content.deploy-landing";

export type DeployLandingJob = JobData<{ deployId: string }>;

/**
 * Queues landing refreshes. Publishes close together collapse into one refresh: while a
 * deploy is still queued (not yet calling the hook), a new publish joins it, since the
 * build reads the content when it runs.
 */
@Injectable()
export class LandingDeploys {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
    private readonly audit: AuditLog,
    @InjectQueue(LANDING_DEPLOY_QUEUE) private readonly queue: Queue<DeployLandingJob>,
  ) {
    this.logger.setContext(LandingDeploys.name);
  }

  async request(actorId: string | null, requestId?: string): Promise<LandingDeployDto> {
    const pending = await this.prisma.landingDeploy.findFirst({ where: { status: "queued" }, include: deployInclude, orderBy: { requestedAt: "desc" } });
    if (pending) return toLandingDeploy(pending);

    const deploy = await this.prisma.landingDeploy.create({
      data: { requestedAt: this.clock.now(), requestedById: actorId },
      include: deployInclude,
    });
    await this.enqueue(deploy.id, deploy.id, requestId);
    this.logger.info({ event: ContentEvent.deployQueued, deployId: deploy.id, actorId }, "Landing deploy queued");
    return toLandingDeploy(deploy);
  }

  /** Puts a failed deploy back in the queue, with a fresh set of attempts. */
  async retry(deployId: string, actorId: string, requestId?: string): Promise<LandingDeployDto | null> {
    const { count } = await this.prisma.landingDeploy.updateMany({
      where: { id: deployId, status: "failed" },
      data: { status: "queued", attempts: 0, errorCode: null, finishedAt: null },
    });
    if (count === 0) return null;
    await this.audit.record({
      actor: { type: "staff", id: actorId },
      action: AuditAction.contentDeployRetried,
      target: { type: AuditTarget.landingDeploy, id: deployId },
      before: { status: "failed" },
      after: { status: "queued" },
    });
    // The failed job is kept for inspection under the deploy's id, so the retry is a new job.
    await this.enqueue(deployId, `${deployId}-retry-${this.clock.now().getTime()}`, requestId);
    this.logger.info({ event: ContentEvent.deployRetried, deployId, actorId }, "Landing deploy retried");
    const deploy = await this.prisma.landingDeploy.findUniqueOrThrow({ where: { id: deployId }, include: deployInclude });
    return toLandingDeploy(deploy);
  }

  private async enqueue(deployId: string, jobId: string, requestId?: string): Promise<void> {
    await this.queue.add("deploy", { deployId, requestId }, { jobId });
  }
}
