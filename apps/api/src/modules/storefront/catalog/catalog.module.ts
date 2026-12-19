import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { StoreCatalogController } from "./features/store-catalog/store-catalog.controller";

/** A store's products as its pages read them (docs/features/commerce/storefront-catalog.md). */
@Module({
  imports: [CommerceModule],
  controllers: [StoreCatalogController],
})
export class StorefrontCatalogModule {}
