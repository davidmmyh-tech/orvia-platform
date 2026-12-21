import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { StoreCatalogController } from "./features/store-catalog/store-catalog.controller";
import { MissedSearchesController } from "./features/missed-searches/missed-searches.controller";
import { VisitsController } from "./features/visits/visits.controller";

/** A store's products as its pages read them (docs/features/commerce/storefront-catalog.md), and the visits its pages count (commerce/sales.md). */
@Module({
  imports: [CommerceModule],
  controllers: [StoreCatalogController, MissedSearchesController, VisitsController],
})
export class StorefrontCatalogModule {}
