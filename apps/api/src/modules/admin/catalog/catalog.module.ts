import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { CatalogNumbersController } from "./features/numbers/numbers.controller";

/** Staff routes for the catalog (docs/features/commerce/catalog.md). */
@Module({
  imports: [CommerceModule],
  controllers: [CatalogNumbersController],
})
export class AdminCatalogModule {}
