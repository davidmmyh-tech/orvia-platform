import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { ShopperInterceptor } from "./domain/shopper.interceptor";
import { AccountController } from "./features/account/account.controller";

/** A shopper's account in a store, for its pages (docs/features/commerce/shopper-accounts.md). */
@Module({
  imports: [CommerceModule],
  controllers: [AccountController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: ShopperInterceptor }],
})
export class StorefrontAccountModule {}
