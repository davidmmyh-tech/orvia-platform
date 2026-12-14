import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { DataEnvelopeInterceptor } from "./common/responses/data-envelope.interceptor";
import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { SecurityModule } from "./common/security/security.module";
import { InfraModule } from "./infra/infra.module";
import { TraceRouteInterceptor } from "./infra/telemetry/trace-route.interceptor";
import { AdminModule } from "./modules/admin/admin.module";
import { MonitoringModule, RequestTimingMiddleware } from "./modules/admin/monitoring/monitoring.module";
import { CustomerModule } from "./modules/customer/customer.module";
import { PublicModule } from "./modules/public/public.module";
import { RetentionRulesModule } from "./bootstrap/retention.rules";

/**
 * The HTTP API. Each business module is added here as it is built (SETUP.md step 0.2).
 * Modules are grouped by who calls them: `modules/admin` (staff, under /v1/admin) and
 * `modules/customer` (the dashboard, every other /v1 route) and `modules/public` (no session).
 * Order matters for global guards: rate limit and CSRF (SecurityModule) run before sign-in
 * (the staff guard for /v1/admin, the customer guard for the rest).
 */
@Module({
  // MonitoringModule again here (same instance) so the timing middleware below can resolve.
  imports: [InfraModule, RetentionRulesModule, SecurityModule, AdminModule, CustomerModule, PublicModule, MonitoringModule],
  providers: [
    // Every response has one of two shapes: `{ data }` on success, ErrorResponse on failure.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: DataEnvelopeInterceptor },
    // Names each request's trace after its route (docs/architecture.md, Telemetry).
    { provide: APP_INTERCEPTOR, useClass: TraceRouteInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Times every request, whatever its group (docs/features/server-monitoring.md).
    consumer.apply(RequestTimingMiddleware).forRoutes("{*path}");
  }
}
