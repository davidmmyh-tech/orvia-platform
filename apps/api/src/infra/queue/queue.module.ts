import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { AppConfig } from "../../config/app-config";

/**
 * BullMQ on the shared Redis (SETUP.md step 0.7).
 *
 * Each module declares its queues in `modules/<module>/jobs/`, named `<module>.<job>`
 * (for example `content.deploy-landing`). The API only adds jobs; processors are
 * registered in `<module>.jobs.module.ts`, which only the worker imports.
 *
 * Every job must be safe to run twice, and its data carries the `requestId` that
 * created it (see JobData), so its logs join the request's logs.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        connection: { url: config.get("REDIS_URL"), maxRetriesPerRequest: null },
        prefix: "queue",
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: "exponential", delay: 5_000 },
          removeOnComplete: { count: 1_000 },
          // Failed jobs are kept so the admin can inspect and retry them.
          removeOnFail: false,
        },
      }),
    }),
  ],
})
export class QueueModule {}

/** Base shape of every job's data. */
export type JobData<T extends object = object> = T & { requestId?: string };
