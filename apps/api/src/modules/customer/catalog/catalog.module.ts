import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { CatalogController } from "./features/catalog/catalog.controller";
import { CategoriesController } from "./features/categories/categories.controller";
import { DetailsController } from "./features/details/details.controller";
import { DraftsController } from "./features/drafts/drafts.controller";
import { ProductsController } from "./features/products/products.controller";
import { ShippingController } from "./features/shipping/shipping.controller";
import { SpecsController } from "./features/specs/specs.controller";
import { VariantsController } from "./features/variants/variants.controller";

/** Dashboard routes for a store's catalog (docs/features/commerce/catalog.md) and its shipping (commerce/checkout.md). */
@Module({
  imports: [CommerceModule, SitesModule, AccountsModule, CustomerAuthModule],
  controllers: [CatalogController, CategoriesController, SpecsController, ProductsController, VariantsController, DetailsController, DraftsController, ShippingController],
})
export class CustomerCatalogModule {}
