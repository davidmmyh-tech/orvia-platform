import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ContentPublisher } from "./domain/content-publisher";
import { LANDING_REFRESH_QUEUE, LandingRefreshes } from "./domain/landing-refreshes";
import { GetEntryController } from "./features/get-entry/get-entry.controller";
import { ListRefreshesController } from "./features/list-refreshes/list-refreshes.controller";
import { ListEntriesController } from "./features/list-entries/list-entries.controller";
import { ListVersionsController } from "./features/list-versions/list-versions.controller";
import { PublishEntryController } from "./features/publish-entry/publish-entry.controller";
import { RetryRefreshController } from "./features/retry-refresh/retry-refresh.controller";
import { RollbackEntryController } from "./features/rollback-entry/rollback-entry.controller";
import { SaveDraftController } from "./features/save-draft/save-draft.controller";
import { SeedContentService } from "./features/seed-content/seed-content.service";

export { contentRules } from "./retention";

/** Public surface: the content:seed script, and the queue for tests. */
export { SeedContentService } from "./features/seed-content/seed-content.service";
export { type RefreshLandingJob, LANDING_REFRESH_QUEUE } from "./domain/landing-refreshes";
export { PublishedContentDto } from "./domain/content-entry.dto";
export { PUBLISHED_CACHE_KEY } from "./domain/content-publisher";
/** Packages refresh the landing after a price change (billing/packages-and-prices.md). */
export { LandingRefreshes } from "./domain/landing-refreshes";

/**
 * Landing CMS (docs/features/landing-cms.md): drafts, published versions and landing
 * refreshes. The API only queues refreshes; the worker runs them (content.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: LANDING_REFRESH_QUEUE })],
  controllers: [
    // Static paths before `:key` ones.
    ListRefreshesController,
    RetryRefreshController,
    ListEntriesController,
    GetEntryController,
    SaveDraftController,
    PublishEntryController,
    ListVersionsController,
    RollbackEntryController,
  ],
  providers: [LandingRefreshes, ContentPublisher, SeedContentService],
  exports: [SeedContentService, LandingRefreshes],
})
export class ContentModule {}
