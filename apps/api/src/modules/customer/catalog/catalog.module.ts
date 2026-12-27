import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { CatalogController } from "./features/catalog/catalog.controller";
import { CategoriesController } from "./features/categories/categories.controller";
import { DetailsController } from "./features/details/details.controller";
import { DraftsController } from "./features/drafts/drafts.controller";
import { ImportController } from "./features/import/import.controller";
import { LinksController } from "./features/links/links.controller";
import { OrdersController } from "./features/orders/orders.controller";
import { ProductsController } from "./features/products/products.controller";
import { RevenueController } from "./features/revenue/revenue.controller";
import { SalesController } from "./features/sales/sales.controller";
import { DiscountsController } from "./features/discounts/discounts.controller";
import { ShippingController } from "./features/shipping/shipping.controller";
import { PaymentsController } from "./features/payments/payments.controller";
import { SpecsController } from "./features/specs/specs.controller";
import { VariantsController } from "./features/variants/variants.controller";

/** Dashboard routes for a store's catalog (docs/features/commerce/catalog.md), its shipping (commerce/checkout.md), its orders (commerce/orders.md) and its sales (commerce/sales.md). */
@Module({
  imports: [CommerceModule, SitesModule, AccountsModule, CustomerAuthModule],
  controllers: [CatalogController, CategoriesController, SpecsController, ProductsController, ImportController, VariantsController, DetailsController, DraftsController, ShippingController, PaymentsController, OrdersController, SalesController, RevenueController, LinksController, DiscountsController],
})
export class CustomerCatalogModule {}
