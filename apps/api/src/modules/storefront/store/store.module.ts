import { Module } from "@nestjs/common";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { CurrentStoreController } from "./features/current-store/current-store.controller";
import { FindByPreviewController } from "./features/find-by-preview/find-by-preview.controller";
import { FindBySlugController } from "./features/find-by-slug/find-by-slug.controller";
import { ReportStoreController } from "./features/report-store/report-store.controller";
import { StoreSiteController } from "./features/store-site/store-site.controller";

/** Finding a store by its host and reading the request's own store (docs/features/sites/request-path.md). */
@Module({
  imports: [SitesModule],
  controllers: [FindBySlugController, FindByPreviewController, CurrentStoreController, ReportStoreController, StoreSiteController],
})
export class StorefrontStoreModule {}
