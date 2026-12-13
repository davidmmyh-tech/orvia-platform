import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { allowedOriginsMiddleware } from "../../common/security/allowed-origins";
import { isCustomerPath } from "../../common/security/route-groups";
import { AppConfig } from "../../config/app-config";
import { AccountsModule } from "./accounts/accounts.module";
import { CustomerAuthModule } from "./auth/auth.module";
import { AiModule } from "./ai/ai.module";
import { BillingModule } from "./billing/billing.module";
import { CustomerFlagsModule } from "./flags/flags.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { RecoveryModule } from "./recovery/recovery.module";

/**
 * Everything the dashboard calls as a signed-in (or signing-in) customer, under /v1 outside
 * /v1/admin, and only from the dashboard's origin (DASHBOARD_URL). Staff routes never live here
 * (customer-accounts/README.md, Staff and customer isolation).
 */
@Module({
  imports: [CustomerAuthModule, AccountsModule, NotificationsModule, RecoveryModule, BillingModule, AiModule, CustomerFlagsModule],
})
export class CustomerModule implements NestModule {
  constructor(private readonly config: AppConfig) {}

  configure(consumer: MiddlewareConsumer): void {
    const dashboardOrigin = new URL(this.config.get("DASHBOARD_URL")).origin;
    consumer.apply(allowedOriginsMiddleware(isCustomerPath, [dashboardOrigin])).forRoutes("{*path}");
  }
}
