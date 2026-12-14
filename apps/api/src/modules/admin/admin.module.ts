import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { RouterModule } from "@nestjs/core";
import { allowedOriginsMiddleware } from "../../common/security/allowed-origins";
import { isAdminPath } from "../../common/security/route-groups";
import { AppConfig } from "../../config/app-config";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { AdminBillingModule } from "./billing/billing.module";
import { ContentModule } from "./content/content.module";
import { FlagsModule } from "./flags/flags.module";
import { MonitoringModule } from "./monitoring/monitoring.module";
import { AdminAiModule } from "./ai/ai.module";
import { PackagesModule } from "./packages/packages.module";
import { AlertsModule } from "./alerts/alerts.module";
import { RetentionModule } from "./retention/retention.module";
import { StaffModule } from "./staff/staff.module";
import { UsersModule } from "./users/users.module";

/** URL prefix of every staff route, after the global `v1`. */
export const ADMIN_PREFIX = "admin";

const modules = [AuthModule, StaffModule, ContentModule, MonitoringModule, AuditModule, FlagsModule, UsersModule, PackagesModule, AdminBillingModule, AdminAiModule, RetentionModule, AlertsModule];

/**
 * Everything the admin app calls, served under /v1/admin/* to staff only, and only from the
 * admin app's origins (ADMIN_ORIGINS). Customer routes live in their own group, never here
 * (plans/01-customer-accounts.md, Staff and customer isolation).
 */
@Module({
  imports: [...modules, RouterModule.register([{ path: ADMIN_PREFIX, module: AdminModule, children: modules }])],
})
export class AdminModule implements NestModule {
  constructor(private readonly config: AppConfig) {}

  configure(consumer: MiddlewareConsumer): void {
    // The middleware checks the path itself: route patterns here are not reliably prefixed.
    consumer.apply(allowedOriginsMiddleware(isAdminPath, this.config.get("ADMIN_ORIGINS"))).forRoutes("{*path}");
  }
}
