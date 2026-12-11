import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { currentRequestId } from "../../../../common/responses/request-id.middleware";
import type { JobData } from "../../../../infra/queue/queue.module";
import type { EmailMessage } from "./email-templates";
import { NotificationEvent } from "./notifications.events";

/** Sends customer emails through the worker (jobs/send-email.processor.ts). */
export const SEND_EMAIL_QUEUE = "notifications.send-email";

export type SendEmailJob = JobData<{ message: EmailMessage }>;

/** Job data holds the address and the link's token, so jobs do not stay in Redis. */
const KEEP_FAILED_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Queues an email. `key` names this one email (for example `verify-<pendingId>-<tokenHashPrefix>`):
 * the same key twice queues once, and it is the provider's idempotency key, so a retried job
 * never sends twice.
 */
@Injectable()
export class Notifications {
  constructor(
    @InjectQueue(SEND_EMAIL_QUEUE) private readonly queue: Queue<SendEmailJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Notifications.name);
  }

  async send(message: EmailMessage, key: string): Promise<void> {
    // BullMQ job ids cannot contain ":".
    const jobId = key.replaceAll(":", "-");
    await this.queue.add(
      "send",
      { message, requestId: currentRequestId() },
      { jobId, removeOnComplete: true, removeOnFail: { age: KEEP_FAILED_MS / 1000 } },
    );
    this.logger.info({ event: NotificationEvent.emailQueued, template: message.template, jobId }, "Email queued");
  }
}
