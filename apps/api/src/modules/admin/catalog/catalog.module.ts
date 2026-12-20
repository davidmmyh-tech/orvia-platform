import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { CatalogNumbersController } from "./features/numbers/numbers.controller";
import { ShoppersController } from "./features/shoppers/shoppers.controller";

/** Staff routes for the catalog (docs/features/commerce/catalog.md), and for a shopper's request about their data (shopper-accounts.md). */
@Module({
  imports: [CommerceModule],
  controllers: [CatalogNumbersController, ShoppersController],
})
export class AdminCatalogModule {}
