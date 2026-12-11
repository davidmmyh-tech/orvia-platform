import { Module } from "@nestjs/common";
import { ConfigModule } from "../config/config.module";
import { CacheModule } from "./cache/cache.module";
import { ClockModule } from "./clock/clock";
import { DatabaseModule } from "./database/database.module";
import { LoggerModule } from "./logger/logger.module";
import { QueueModule } from "./queue/queue.module";
import { RedisModule } from "./redis/redis.module";

/** What both the API and the worker need. */
@Module({
  imports: [ConfigModule, LoggerModule, ClockModule, DatabaseModule, RedisModule, QueueModule, CacheModule],
})
export class InfraModule {}
