import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { RouterModule } from "@nestjs/core";
import { allowedOriginsMiddleware } from "../../common/security/allowed-origins";
import { AppConfig } from "../../config/app-config";
import { AuthModule } from "./auth/auth.module";
import { ContentModule } from "./content/content.module";
import { MonitoringModule } from "./monitoring/monitoring.module";
import { StaffModule } from "./staff/staff.module";

/** URL prefix of every staff route, after the global `v1`. */
export const ADMIN_PREFIX = "admin";

const modules = [AuthModule, StaffModule, ContentModule, MonitoringModule];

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
    consumer.apply(allowedOriginsMiddleware(`/v1/${ADMIN_PREFIX}/`, this.config.get("ADMIN_ORIGINS"))).forRoutes("{*path}");
  }
}
