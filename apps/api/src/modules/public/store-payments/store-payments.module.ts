import { Module } from "@nestjs/common";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { GatewayMessagesController } from "./features/gateway-messages/gateway-messages.controller";

/** Where stores' own gateways send their messages (docs/features/commerce/online-payment.md). */
@Module({
  imports: [CommerceModule],
  controllers: [GatewayMessagesController],
})
export class StorePaymentsModule {}
