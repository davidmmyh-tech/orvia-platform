import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ContentPublisher } from "./domain/content-publisher";
import { LANDING_DEPLOY_QUEUE, LandingDeploys } from "./domain/landing-deploys";
import { GetEntryController } from "./features/get-entry/get-entry.controller";
import { ListDeploysController } from "./features/list-deploys/list-deploys.controller";
import { ListEntriesController } from "./features/list-entries/list-entries.controller";
import { ListVersionsController } from "./features/list-versions/list-versions.controller";
import { PublishEntryController } from "./features/publish-entry/publish-entry.controller";
import { RetryDeployController } from "./features/retry-deploy/retry-deploy.controller";
import { RollbackEntryController } from "./features/rollback-entry/rollback-entry.controller";
import { SaveDraftController } from "./features/save-draft/save-draft.controller";
import { SeedContentService } from "./features/seed-content/seed-content.service";

export { contentRules } from "./retention";

/** Public surface: the content:seed script, and the queue for tests. */
export { SeedContentService } from "./features/seed-content/seed-content.service";
export { type DeployLandingJob, LANDING_DEPLOY_QUEUE } from "./domain/landing-deploys";
export { PublishedContentDto } from "./domain/content-entry.dto";
export { PUBLISHED_CACHE_KEY } from "./domain/content-publisher";
/** Packages refresh the landing after a price change (billing/packages-and-prices.md). */
export { LandingDeploys } from "./domain/landing-deploys";

/**
 * Landing CMS (docs/features/landing-cms.md): drafts, published versions and landing
 * refreshes. The API only queues refreshes; the worker runs them (content.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: LANDING_DEPLOY_QUEUE })],
  controllers: [
    // Static paths before `:key` ones.
    ListDeploysController,
    RetryDeployController,
    ListEntriesController,
    GetEntryController,
    SaveDraftController,
    PublishEntryController,
    ListVersionsController,
    RollbackEntryController,
  ],
  providers: [LandingDeploys, ContentPublisher, SeedContentService],
  exports: [SeedContentService, LandingDeploys],
})
export class ContentModule {}
