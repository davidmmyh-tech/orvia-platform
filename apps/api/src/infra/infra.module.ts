import { Module } from "@nestjs/common";
import { ConfigModule } from "@/config/config.module";
import { CacheModule } from "./cache/cache.module";
import { ClockModule } from "./clock/clock";
import { DatabaseModule } from "./database/database.module";
import { LoggerModule, RecentLogsModule } from "./logger/logger.module";
import { ProvidersModule } from "./providers/providers.module";
import { AuditLogModule } from "./audit/audit.module";
import { StaffAlertsModule } from "./alerts/alerts.module";
import { DailyCountersModule } from "./metrics/daily-counters";
import { QueueModule } from "./queue/queue.module";
import { RedisModule } from "./redis/redis.module";
import { TelemetryModule } from "./telemetry/telemetry.module";

/** What both the API and the worker need. */
@Module({
  imports: [ConfigModule, TelemetryModule, LoggerModule, RecentLogsModule, ClockModule, DatabaseModule, RedisModule, QueueModule, CacheModule, ProvidersModule, AuditLogModule, StaffAlertsModule, DailyCountersModule],
})
export class InfraModule {}
