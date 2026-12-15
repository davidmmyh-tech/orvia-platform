/**
 * Liveness and readiness for the host and the uptime check (health-checks.md). Public, not under
 * `/v1`, never rate limited.
 */
import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";
import { CheckHealthController } from "./features/check-health/check-health.controller";
import { ReadinessService } from "./features/check-health/readiness.service";

@Module({
  imports: [TerminusModule.forRoot({ errorLogStyle: "json" })],
  controllers: [CheckHealthController],
  providers: [ReadinessService],
})
export class HealthModule {}
