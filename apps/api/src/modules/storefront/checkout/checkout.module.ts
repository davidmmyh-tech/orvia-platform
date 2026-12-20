import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { CartController } from "./features/cart/cart.controller";
import { OrdersController } from "./features/orders/orders.controller";

/** A shopper's cart and placing an order, for a store's pages (docs/features/commerce/checkout.md). */
@Module({
  imports: [CommerceModule],
  controllers: [CartController, OrdersController],
})
export class StorefrontCheckoutModule {}
