import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { TaskRunner } from "../domain/task-runner";
import { RUN_TASKS_QUEUE, type RunTasksJob } from "../domain/tasks";

/**
 * Runs tasks into drafts (docs/features/plan-and-tasks.md). `run`: one workspace's ready tasks,
 * one after the other. `sweep`, every minute: wakes the workspaces with work nobody is running.
 * Neither retries: a task records its own failure, and the sweep comes back.
 */
@Processor(RUN_TASKS_QUEUE, { concurrency: 4 })
export class RunTasksProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly runner: TaskRunner,
    @InjectQueue(RUN_TASKS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("sweep", { every: 60_000 }, { name: "sweep", opts: { attempts: 1, removeOnComplete: true, removeOnFail: 20 } });
  }

  async process(job: Job<RunTasksJob>): Promise<void> {
    if (job.name === "sweep" || !job.data.workspaceId) await this.runner.sweep();
    else await this.runner.runWorkspace(job.data.workspaceId);
  }
}
