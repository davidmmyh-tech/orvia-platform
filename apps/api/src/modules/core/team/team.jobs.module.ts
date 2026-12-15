import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { RUN_TASKS_QUEUE } from "./domain/tasks";
import { RunTasksProcessor } from "./jobs/run-tasks.processor";
import { TeamModule } from "./team.module";

/** The team's job processor: running tasks into drafts. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: RUN_TASKS_QUEUE }), TeamModule],
  providers: [RunTasksProcessor],
})
export class TeamJobsModule {}
