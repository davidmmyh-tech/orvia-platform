import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { EmailErrorCode, EmailOperation, type EmailProvider, type OutgoingEmail, type SentEmail } from "../email-provider.port";

export interface SimulatedEmail extends OutgoingEmail {
  providerMessageId: string;
}

export interface SimulatedEmailOptions {
  log: ProviderLog;
  /** Each sent email is also written here as `<id>.json`, so a developer or an e2e test can open its links. */
  outboxDir?: string;
  /** Message ids; tests pass a counter. */
  nextId?: () => string;
}

/**
 * Sends nothing: keeps each email in `outbox` (and the outbox folder when set). Used locally
 * and in tests. A recipient whose name contains `+reject` is refused and `+unavailable`
 * fails as if the provider were down, so callers can test both paths.
 */
export class SimulatedEmailProvider implements EmailProvider {
  readonly name = "simulated";
  readonly outbox: SimulatedEmail[] = [];
  private readonly byKey = new Map<string, string>();
  private readonly nextId: () => string;

  constructor(private readonly options: SimulatedEmailOptions) {
    this.nextId = options.nextId ?? (() => `sim_${randomUUID()}`);
  }

  send(email: OutgoingEmail): Promise<SentEmail> {
    return callProvider({ provider: this.name, operation: EmailOperation.send, log: this.options.log, policy: { attempts: 1 } }, async () => {
      const localPart = email.to.split("@")[0] ?? "";
      if (localPart.includes("+reject")) throw new ProviderRejected(EmailErrorCode.invalidRecipient);
      if (localPart.includes("+unavailable")) throw new ProviderUnavailable(ProviderErrorCode.unreachable);

      const known = this.byKey.get(email.idempotencyKey);
      if (known) return { providerMessageId: known };

      const providerMessageId = this.nextId();
      this.byKey.set(email.idempotencyKey, providerMessageId);
      const sent = { ...email, providerMessageId };
      this.outbox.push(sent);
      if (this.options.outboxDir) {
        await mkdir(this.options.outboxDir, { recursive: true });
        await writeFile(path.join(this.options.outboxDir, `${providerMessageId}.json`), JSON.stringify(sent, null, 2));
      }
      return { providerMessageId };
    });
  }

  /** The emails sent to one address, oldest first. */
  sentTo(address: string): SimulatedEmail[] {
    return this.outbox.filter((email) => email.to === address);
  }
}
