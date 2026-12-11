import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { MonitoringService } from "./domain/monitoring.service";
import { GetOverviewController } from "./features/get-overview/get-overview.controller";
import { ListLogsController } from "./features/list-logs/list-logs.controller";
import { RequestTimingMiddleware } from "./features/record-requests/request-timing.middleware";

/** Public surface, for tests. */
export { MonitoringService } from "./domain/monitoring.service";

/**
 * Server monitoring (docs/features/server-monitoring.md): health and performance of the API
 * process, its host and the database, and its recent logs. Admin only. The API imports it;
 * the worker does not.
 */
@Module({
  controllers: [GetOverviewController, ListLogsController],
  providers: [MonitoringService, RequestTimingMiddleware],
})
export class MonitoringModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestTimingMiddleware).forRoutes("{*path}");
  }
}
