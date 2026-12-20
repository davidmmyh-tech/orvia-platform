import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject } from "@nestjs/common";
import { type Job, UnrecoverableError } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { EMAIL_PROVIDER, type EmailProvider } from "@/infra/providers/email/email-provider.port";
import { ProviderRejected, ProviderUnavailable } from "@/infra/providers/provider-error";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { renderEmail } from "../domain/email-templates";
import { EmailSuppressions } from "../domain/email-suppressions";
import { NotificationEvent } from "../domain/notifications.events";
import { SEND_EMAIL_QUEUE, type SendEmailJob } from "../domain/notifications";

/**
 * Renders one email and sends it through the email port. The job id is the idempotency key,
 * so a retry after a lost answer never sends twice. A refused email (bad address, bad request)
 * is not retried; an unreachable provider is, with the queue's backoff.
 */
@Processor(SEND_EMAIL_QUEUE)
export class SendEmailProcessor extends WorkerHost {
  constructor(
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly suppressions: EmailSuppressions,
    private readonly counters: DailyCounters,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(SendEmailProcessor.name);
  }

  async process(job: Job<SendEmailJob>): Promise<void> {
    const { message, requestId } = job.data;
    const log = { jobId: job.id, requestId, template: message.template };

    // A bounced or complaining address gets nothing more (admin-views-bounces-and-recovery.md).
    if (await this.suppressions.isSuppressed(message.to)) {
      this.logger.info({ ...log, event: NotificationEvent.emailSkippedSuppressed }, "Email skipped, address suppressed");
      await this.counters.add("emails_suppressed");
      return;
    }

    const { subject, html, text } = renderEmail(message);
    try {
      const sent = await this.email.send({ to: message.to, subject, html, text, template: message.template, idempotencyKey: job.id!, ...(message.sender ? { sender: message.sender } : {}) });
      this.logger.info({ ...log, event: NotificationEvent.emailSent, providerMessageId: sent.providerMessageId }, "Email sent");
      await this.counters.add("emails_sent");
    } catch (error) {
      const errorCode = (error as { errorCode?: string }).errorCode ?? "unknown";
      // Refused, or unavailable in a way waiting will not fix (a spent quota): stop now.
      const hopeless = error instanceof ProviderRejected || (error instanceof ProviderUnavailable && !error.retryable);
      const final = hopeless || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      if (final) {
        this.logger.error({ ...log, event: NotificationEvent.emailFailed, errorCode, attempt: job.attemptsMade + 1 }, "Email not sent");
        await this.counters.add("emails_failed");
      } else {
        this.logger.warn({ ...log, event: NotificationEvent.emailRetrying, errorCode, attempt: job.attemptsMade + 1 }, "Email not sent, retrying");
      }
      if (hopeless) throw new UnrecoverableError(errorCode);
      throw error;
    }
  }
}
