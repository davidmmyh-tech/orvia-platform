import { Inject, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Redis } from "ioredis";
import { InfraModule } from "./infra/infra.module";
import { ContentJobsModule } from "./modules/core/content/content.jobs.module";
import { RetentionJobsModule } from "./modules/core/retention/retention.jobs.module";
import { AiJobsModule } from "./modules/core/ai/ai.jobs.module";
import { TeamJobsModule } from "./modules/core/team/team.jobs.module";
import { SocialJobsModule } from "./modules/core/social/social.jobs.module";
import { FilesJobsModule } from "./modules/core/files/files.jobs.module";
import { AccountsJobsModule } from "./modules/core/accounts/accounts.jobs.module";
import { BillingJobsModule } from "./modules/core/billing/billing.jobs.module";
import { EntitlementsJobsModule } from "./modules/core/entitlements/entitlements.jobs.module";
import { ExportsJobsModule } from "./modules/core/exports/exports.jobs.module";
import { CommerceJobsModule } from "./modules/core/commerce/commerce.jobs.module";
import { SupportJobsModule } from "./modules/core/support/support.jobs.module";
import { DesignsJobsModule } from "@/modules/core/designs/designs.jobs.module";
import { PagesJobsModule } from "./modules/core/pages/pages.jobs.module";
import { SitesJobsModule } from "./modules/core/sites/sites.jobs.module";
import { OutboxJobsModule } from "./modules/core/outbox/outbox.jobs.module";
import { NotificationsJobsModule } from "./modules/core/notifications/notifications.jobs.module";
import { REDIS } from "./infra/redis/redis.module";
import { RetentionRulesModule } from "./bootstrap/retention.rules";

/** Key the worker refreshes while it runs. The admin monitoring view reads it. */
export const WORKER_HEARTBEAT_KEY = "worker:heartbeat";
const HEARTBEAT_EVERY_MS = 15_000;

/**
 * The background worker: runs jobs, serves no HTTP. Each module's processors are
 * added here through its `<module>.jobs.module.ts` (SETUP.md step 0.7).
 */
@Module({
  imports: [InfraModule, RetentionRulesModule, ContentJobsModule, RetentionJobsModule, NotificationsJobsModule, AccountsJobsModule, AiJobsModule, TeamJobsModule, SocialJobsModule, BillingJobsModule, EntitlementsJobsModule, FilesJobsModule, ExportsJobsModule, SitesJobsModule, PagesJobsModule, CommerceJobsModule, SupportJobsModule, DesignsJobsModule, OutboxJobsModule],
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
