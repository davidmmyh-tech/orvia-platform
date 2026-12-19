import { BullModule } from "@nestjs/bullmq";
import { BullMQOtel } from "bullmq-otel";
import { Module } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";

/** How long a finished or failed job stays in Redis (retention rule `platform.finished_jobs`). */
export const FINISHED_JOB_KEEP_SECONDS = 7 * 24 * 60 * 60;

/**
 * BullMQ on the shared Redis (SETUP.md step 0.7).
 *
 * Each module declares its queues in `modules/<module>/jobs/`, named `<module>.<job>`
 * (for example `content.refresh-landing`). The API only adds jobs; processors are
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
        // Adding a job and running it are spans of one trace, from the request to the worker. Does nothing while telemetry is off.
        telemetry: new BullMQOtel({ tracerName: "orvistra-queue" }),
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: "exponential", delay: 5_000 },
          removeOnComplete: { age: FINISHED_JOB_KEEP_SECONDS, count: 1_000 },
          // Failed jobs are kept a week so the admin can inspect and retry them.
          removeOnFail: { age: FINISHED_JOB_KEEP_SECONDS },
        },
      }),
    }),
  ],
})
export class QueueModule {}

/** Base shape of every job's data. */
export type JobData<T extends object = object> = T & { requestId?: string };
