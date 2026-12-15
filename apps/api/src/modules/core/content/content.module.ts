/**
 * The landing's content (docs/features/landing-cms.md): entries, their published versions, and the
 * refresh that tells the landing to read them again.
 */
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ContentEntries } from "./domain/content-entries";
import { ContentPublisher } from "./domain/content-publisher";
import { SeedContentService } from "./domain/seed-content";
import { LANDING_REFRESH_QUEUE, LandingRefreshes } from "./domain/landing-refreshes";

export { SeedContentService } from "./domain/seed-content";
export { contentRules } from "./retention";

/** Public surface: the content:seed script, and the queue for tests. */
export { type RefreshLandingJob, LANDING_REFRESH_QUEUE } from "./domain/landing-refreshes";
export { PublishedContentDto } from "./domain/content-entry.dto";
export { PUBLISHED_CACHE_KEY } from "./domain/content-publisher";
/** Packages refresh the landing after a price change (billing/packages-and-prices.md). */
export { LandingRefreshes, REFRESH_LIST_LIMIT } from "./domain/landing-refreshes";
export { ContentEntries, HISTORY_LIMIT } from "./domain/content-entries";

/**
 * Landing CMS (docs/features/landing-cms.md): drafts, published versions and landing
 * refreshes. The API only queues refreshes; the worker runs them (content.jobs.module.ts).
 */
// For this module's features in the caller groups.
export { ApiContentKeyParam, ContentKeyPipe } from "./domain/content-key";
export { ContentEntryDto, ContentEntrySummaryDto, ContentVersionDto, entryInclude, toEntry, toEntrySummary } from "./domain/content-entry.dto";
export { ContentEvent } from "./domain/content.events";
export { ContentPublisher, draftConflict } from "./domain/content-publisher";
export { LandingRefreshDto, refreshInclude, toLandingRefresh } from "./domain/landing-refresh.dto";
export { PublishResultDto } from "./domain/publish-result.dto";
export { assertPublishable, parseContent } from "./domain/content-validation";

@Module({
  imports: [BullModule.registerQueue({ name: LANDING_REFRESH_QUEUE })],
  providers: [LandingRefreshes, ContentPublisher, ContentEntries, SeedContentService],
  exports: [LandingRefreshes, ContentPublisher, ContentEntries, SeedContentService],
})
export class ContentModule {}
