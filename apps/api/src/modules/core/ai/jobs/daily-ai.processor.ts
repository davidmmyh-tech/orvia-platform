import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { AiMediaModels } from "../domain/ai-media-models";
import { AiRates } from "../domain/ai-rates";
import { AI_DAILY_QUEUE, AiSpendCheck } from "../domain/ai-spend-check";

/**
 * Once a day, a few hours into the UTC day so the provider's numbers for the day before are in:
 * reads the prices of the models in use (text, pictures, 3D), then compares yesterday's cost with the provider's bill.
 */
@Processor(AI_DAILY_QUEUE)
export class DailyAiProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly rates: AiRates,
    private readonly media: AiMediaModels,
    private readonly spend: AiSpendCheck,
    @InjectQueue(AI_DAILY_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("daily", { pattern: "30 3 * * *", tz: "UTC" }, { name: "daily-ai" });
  }

  /** A failed reading is an alert or a log line and the next day's try, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.rates.refresh();
    await this.media.refresh();
    await this.spend.run();
  }
}
