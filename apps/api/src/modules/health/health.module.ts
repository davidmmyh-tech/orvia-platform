import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";
import { CheckHealthController } from "./features/check-health/check-health.controller";

@Module({
  imports: [TerminusModule.forRoot({ errorLogStyle: "json" })],
  controllers: [CheckHealthController],
})
export class HealthModule {}
