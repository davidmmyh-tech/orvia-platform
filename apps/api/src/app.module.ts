import { Module } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { DataEnvelopeInterceptor } from "./common/responses/data-envelope.interceptor";
import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { SecurityModule } from "./common/security/security.module";
import { InfraModule } from "./infra/infra.module";
import { AuthModule } from "./modules/auth/auth.module";
import { ContentModule } from "./modules/content/content.module";
import { HealthModule } from "./modules/health/health.module";
import { MonitoringModule } from "./modules/monitoring/monitoring.module";
import { StaffModule } from "./modules/staff/staff.module";

/**
 * The HTTP API. Each business module is added here as it is built (SETUP.md step 0.2).
 * Order matters for global guards: rate limit and CSRF (SecurityModule) run before sign-in (AuthModule).
 */
@Module({
  imports: [InfraModule, SecurityModule, AuthModule, HealthModule, StaffModule, ContentModule, MonitoringModule],
  providers: [
    // Every response has one of two shapes: `{ data }` on success, ErrorResponse on failure.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: DataEnvelopeInterceptor },
  ],
})
export class AppModule {}
