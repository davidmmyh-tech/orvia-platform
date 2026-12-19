import { Module } from "@nestjs/common";
import { MonitoringService } from "./domain/monitoring.service";
import { GetOverviewController } from "./features/get-overview/get-overview.controller";
import { ListLogsController } from "./features/list-logs/list-logs.controller";
import { OutboxController } from "./features/outbox/outbox.controller";
import { OutboxModule } from "@/modules/core/outbox/outbox.module";
import { RequestTimingMiddleware } from "./features/record-requests/request-timing.middleware";

/**
 * Public surface: the service for tests, and the timing middleware. AppModule applies the
 * middleware to every route: applied here, the admin route prefix would limit it to /v1/admin.
 */
export { MonitoringService } from "./domain/monitoring.service";
export { RequestTimingMiddleware } from "./features/record-requests/request-timing.middleware";

/**
 * Server monitoring (docs/features/server-monitoring.md): health and performance of the API
 * process, its host and the database, its recent logs, and the outbox (docs/features/outbox.md). Admin only. The API imports it;
 * the worker does not.
 */
@Module({
  imports: [OutboxModule],
  controllers: [GetOverviewController, ListLogsController, OutboxController],
  providers: [MonitoringService, RequestTimingMiddleware],
  exports: [MonitoringService, RequestTimingMiddleware],
})
export class MonitoringModule {}
