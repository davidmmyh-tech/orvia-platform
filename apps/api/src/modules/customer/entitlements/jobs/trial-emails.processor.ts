import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { Trials } from "../domain/trials";

/** The trial's "ends soon" and "ended" emails, every hour (trial-and-limits.md, Trial). */
export const TRIAL_EMAILS_QUEUE = "entitlements.trial-emails";
const HOURLY_MS = 60 * 60 * 1000;

@Processor(TRIAL_EMAILS_QUEUE)
export class TrialEmailsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly trials: Trials,
    @InjectQueue(TRIAL_EMAILS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("hourly", { every: HOURLY_MS }, { name: "trial-emails" });
  }

  /** Logs its own summary; one account failing does not stop the others. */
  async process(): Promise<void> {
    await this.trials.runEmails();
  }
}
