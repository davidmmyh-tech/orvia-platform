import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { allowedOriginsMiddleware } from "@/common/security/allowed-origins";
import { isCustomerPath } from "@/common/security/route-groups";
import { AppConfig } from "@/config/app-config";
import { CustomerAccountsModule } from "./accounts/accounts.module";
import { CustomerAuthFeaturesModule } from "./auth/auth.module";
import { CustomerAiModule } from "./ai/ai.module";
import { CustomerBillingModule } from "./billing/billing.module";
import { CustomerBrandModule } from "./brand/brand.module";
import { CustomerBriefModule } from "./brief/brief.module";
import { CustomerSiteModule } from "./site/site.module";
import { CustomerCatalogModule } from "./catalog/catalog.module";
import { CustomerInboxModule } from "./inbox/inbox.module";
import { CustomerRealtimeModule } from "./realtime/realtime.module";
import { CustomerSupportModule } from "./support/support.module";
import { CustomerDesignsModule } from "./designs/designs.module";
import { CustomerOnboardingModule } from "./onboarding/onboarding.module";
import { CustomerTeamModule } from "./team/team.module";
import { CustomerSocialModule } from "./social/social.module";
import { CustomerFilesModule } from "./files/files.module";
import { CustomerFlagsModule } from "./flags/flags.module";
import { CustomerNotificationsModule } from "./notifications/notifications.module";
import { CustomerRecoveryModule } from "./recovery/recovery.module";

/**
 * Everything the dashboard calls as a signed-in (or signing-in) customer, under /v1 outside
 * /v1/admin, and only from the dashboard's origin (DASHBOARD_URL). Staff routes never live here
 * (customer-accounts/README.md, Staff and customer isolation).
 */
@Module({
  imports: [CustomerAuthFeaturesModule, CustomerAccountsModule, CustomerNotificationsModule, CustomerRecoveryModule, CustomerBillingModule, CustomerAiModule, CustomerBriefModule, CustomerTeamModule, CustomerSocialModule, CustomerFilesModule, CustomerBrandModule, CustomerFlagsModule, CustomerSiteModule, CustomerCatalogModule, CustomerInboxModule, CustomerRealtimeModule, CustomerSupportModule, CustomerOnboardingModule, CustomerDesignsModule],
})
export class CustomerModule implements NestModule {
  constructor(private readonly config: AppConfig) {}

  configure(consumer: MiddlewareConsumer): void {
    const dashboardOrigin = new URL(this.config.get("DASHBOARD_URL")).origin;
    consumer.apply(allowedOriginsMiddleware(isCustomerPath, [dashboardOrigin])).forRoutes("{*path}");
  }
}
