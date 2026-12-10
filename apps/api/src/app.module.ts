import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AllExceptionsFilter } from "./common/errors/all-exceptions.filter";
import { SecurityModule } from "./common/security/security.module";
import { InfraModule } from "./infra/infra.module";
import { HealthModule } from "./modules/health/health.module";

/** The HTTP API. Each business module is added here as it is built (SETUP.md step 0.2). */
@Module({
  imports: [InfraModule, SecurityModule, HealthModule],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
