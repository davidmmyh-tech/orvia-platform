import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { PagesModule } from "@/modules/core/pages/pages.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { PageNumbersController } from "./features/page-numbers/page-numbers.controller";
import { AccountWebsitesController } from "./features/account-websites/account-websites.controller";
import { OwnDomainsController } from "./features/own-domains/own-domains.controller";
import { StoreReportsController } from "./features/store-reports/store-reports.controller";
import { StoresController } from "./features/stores/stores.controller";

/** Staff routes for stores (docs/features/sites/store.md, abuse-controls.md). */
@Module({
  imports: [SitesModule, PagesModule, EntitlementsModule],
  controllers: [AccountWebsitesController, PageNumbersController, OwnDomainsController, StoresController, StoreReportsController],
})
export class AdminSitesModule {}
