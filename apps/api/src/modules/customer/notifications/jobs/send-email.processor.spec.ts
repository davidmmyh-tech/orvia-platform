import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import type { PinoLogger } from "nestjs-pino";
import type { EmailProvider, OutgoingEmail } from "../../../../infra/providers/email/email-provider.port";
import { ProviderRejected, ProviderUnavailable } from "../../../../infra/providers/provider-error";
import type { DailyCounters } from "../../../../infra/metrics/daily-counters";
import type { EmailSuppressions } from "../domain/email-suppressions";
import type { SendEmailJob } from "../domain/notifications";
import { SendEmailProcessor } from "./send-email.processor";

/** In-memory email port: keeps sends, dedupes by idempotency key, refuses +reject and fails +unavailable. */
class FakeEmail implements EmailProvider {
  readonly name = "simulated" as const;
  readonly outbox: OutgoingEmail[] = [];
  async send(email: OutgoingEmail) {
    if (email.to.includes("+reject")) throw new ProviderRejected("provider_invalid_request");
    if (email.to.includes("+unavailable")) throw new ProviderUnavailable("provider_unreachable");
    if (!this.outbox.some((sent) => sent.idempotencyKey === email.idempotencyKey)) this.outbox.push(email);
    return { providerMessageId: "fake-1" };
  }
  readWebhook(): never {
    throw new Error("not used here");
  }
}

/** No address is suppressed unless the test says so. */
const suppressions = (suppressed: string[] = []) => ({ isSuppressed: async (to: string) => suppressed.includes(to) }) as unknown as EmailSuppressions;
const counters = () => ({ add: jest.fn(async () => undefined) }) as unknown as DailyCounters & { add: jest.Mock };

const logger = { setContext: () => {}, info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as PinoLogger;

const job = (to: string, attemptsMade = 0): Job<SendEmailJob> =>
  ({
    id: "verify-1-abc",
    attemptsMade,
    opts: { attempts: 5 },
    data: { message: { template: "password_changed", to, locale: "en", params: { name: "Test Owner" } }, requestId: "req-1" },
  }) as unknown as Job<SendEmailJob>;

describe("SendEmailProcessor", () => {
  it("sends the rendered email with the job id as idempotency key", async () => {
    const email = new FakeEmail();
    await new SendEmailProcessor(email, suppressions(), counters(), logger).process(job("owner@example.test"));
    await new SendEmailProcessor(email, suppressions(), counters(), logger).process(job("owner@example.test"));
    expect(email.outbox).toHaveLength(1);
    expect(email.outbox[0]).toMatchObject({ to: "owner@example.test", subject: "Your Orvia password was changed", template: "password_changed" });
  });

  it("stops at once when the provider refuses the email", async () => {
    const processor = new SendEmailProcessor(new FakeEmail(), suppressions(), counters(), logger);
    await expect(processor.process(job("owner+reject@example.test"))).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it("lets the queue retry when the provider is unavailable", async () => {
    const processor = new SendEmailProcessor(new FakeEmail(), suppressions(), counters(), logger);
    const error = await processor.process(job("owner+unavailable@example.test")).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(UnrecoverableError);
    expect(error).toBeInstanceOf(Error);
  });

  it("never logs the recipient", async () => {
    const info = jest.fn();
    const quiet = { ...logger, info, warn: info, error: info } as unknown as PinoLogger;
    await new SendEmailProcessor(new FakeEmail(), suppressions(), counters(), quiet).process(job("owner@example.test"));
    expect(JSON.stringify(info.mock.calls)).not.toContain("owner@example.test");
  });

  it("skips a suppressed address without calling the provider, and counts it", async () => {
    const email = new FakeEmail();
    const count = counters();
    await new SendEmailProcessor(email, suppressions(["owner@example.test"]), count, logger).process(job("owner@example.test"));
    expect(email.outbox).toEqual([]);
    expect(count.add).toHaveBeenCalledWith("emails_suppressed");
  });

  it("counts sent and finally failed emails", async () => {
    const count = counters();
    await new SendEmailProcessor(new FakeEmail(), suppressions(), count, logger).process(job("owner@example.test"));
    await new SendEmailProcessor(new FakeEmail(), suppressions(), count, logger).process(job("owner+reject@example.test")).catch(() => undefined);
    expect(count.add.mock.calls).toEqual([["emails_sent"], ["emails_failed"]]);
  });
});
