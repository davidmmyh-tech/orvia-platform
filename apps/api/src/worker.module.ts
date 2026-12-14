import { Inject, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Redis } from "ioredis";
import { InfraModule } from "./infra/infra.module";
import { ContentJobsModule } from "./modules/admin/content/content.jobs.module";
import { RetentionJobsModule } from "./modules/admin/retention/retention.jobs.module";
import { AiJobsModule } from "./modules/customer/ai/ai.jobs.module";
import { AccountsJobsModule } from "./modules/customer/accounts/accounts.jobs.module";
import { BillingJobsModule } from "./modules/customer/billing/billing.jobs.module";
import { EntitlementsJobsModule } from "./modules/customer/entitlements/entitlements.jobs.module";
import { NotificationsJobsModule } from "./modules/customer/notifications/notifications.jobs.module";
import { REDIS } from "./infra/redis/redis.module";
import { RetentionRulesModule } from "./retention.rules";

/** Key the worker refreshes while it runs. The admin monitoring view reads it. */
export const WORKER_HEARTBEAT_KEY = "worker:heartbeat";
const HEARTBEAT_EVERY_MS = 15_000;

/**
 * The background worker: runs jobs, serves no HTTP. Each module's processors are
 * added here through its `<module>.jobs.module.ts` (SETUP.md step 0.7).
 */
@Module({
  imports: [InfraModule, RetentionRulesModule, ContentJobsModule, RetentionJobsModule, NotificationsJobsModule, AccountsJobsModule, AiJobsModule, BillingJobsModule, EntitlementsJobsModule],
})
export class WorkerModule implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onApplicationBootstrap(): void {
    const beat = () => {
      this.redis.set(WORKER_HEARTBEAT_KEY, new Date().toISOString(), "PX", HEARTBEAT_EVERY_MS * 4).catch(() => {
        // Redis down: readiness and alerts report it; the next beat retries.
      });
    };
    beat();
    this.timer = setInterval(beat, HEARTBEAT_EVERY_MS);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }
}
