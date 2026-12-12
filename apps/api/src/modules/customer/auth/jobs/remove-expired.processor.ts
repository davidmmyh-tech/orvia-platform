import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { CustomerAuthEvent } from "../domain/auth.events";

/** Removes expired pending sign-ups, links and invites once a day. */
export const REMOVE_EXPIRED_QUEUE = "customer-auth.remove-expired";
const DAILY_MS = 24 * 60 * 60 * 1000;

@Processor(REMOVE_EXPIRED_QUEUE)
export class RemoveExpiredProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
    @InjectQueue(REMOVE_EXPIRED_QUEUE) private readonly queue: Queue,
  ) {
    super();
    this.logger.setContext(RemoveExpiredProcessor.name);
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("daily", { every: DAILY_MS }, { name: "remove-expired" });
  }

  async process(job: Job): Promise<void> {
    const now = this.clock.now();
    const signups = await this.prisma.pendingSignup.deleteMany({ where: { expiresAt: { lte: now } } });
    const tokens = await this.prisma.userToken.deleteMany({ where: { expiresAt: { lte: now } } });
    const invites = await this.prisma.invite.deleteMany({ where: { expiresAt: { lte: now } } });
    this.logger.info(
      { event: CustomerAuthEvent.expiredRemoved, jobId: job.id, pendingSignups: signups.count, tokens: tokens.count, invites: invites.count },
      "Expired sign-ups and links removed",
    );
  }
}
