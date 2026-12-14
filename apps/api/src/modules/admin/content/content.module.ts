import { Module } from "@nestjs/common";
import { ContentModule } from "@/modules/core/content/content.module";
import { GetEntryController } from "./features/get-entry/get-entry.controller";
import { ListEntriesController } from "./features/list-entries/list-entries.controller";
import { ListRefreshesController } from "./features/list-refreshes/list-refreshes.controller";
import { ListVersionsController } from "./features/list-versions/list-versions.controller";
import { PublishEntryController } from "./features/publish-entry/publish-entry.controller";
import { RetryRefreshController } from "./features/retry-refresh/retry-refresh.controller";
import { RollbackEntryController } from "./features/rollback-entry/rollback-entry.controller";
import { SaveDraftController } from "./features/save-draft/save-draft.controller";

/** Staff routes for the landing CMS. */
@Module({
  imports: [ContentModule],
  controllers: [
    ListRefreshesController,
    RetryRefreshController,
    ListEntriesController,
    GetEntryController,
    SaveDraftController,
    PublishEntryController,
    ListVersionsController,
    RollbackEntryController,
  ],
})
export class AdminContentModule {}
