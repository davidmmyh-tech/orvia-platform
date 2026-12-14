import { simulatedWait } from "../../simulations";
import { randomUUID } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { EmailErrorCode, EmailOperation, type EmailProvider, type EmailWebhookEvent, type IncomingWebhook, type OutgoingEmail, type SentEmail } from "../email-provider.port";
import { parseWebhookBody, recipientsOf, signWebhook, verifyWebhookSignature } from "./webhook-signature";

/** The simulator's own webhook body: what a developer or test sends to POST /v1/webhooks/email. */
export interface SimulatedWebhookBody {
  type: "bounced" | "complained" | "unsuppressed" | "delivered";
  /** Bounces only; a temporary bounce is ignored, as with Resend. */
  permanent?: boolean;
  recipients: string[];
}

export interface SimulatedEmail extends OutgoingEmail {
  providerMessageId: string;
}

export interface SimulatedEmailOptions {
  log: ProviderLog;
  /** Each sent email is also written here as `<id>.json`, so a developer or an e2e test can open its links. */
  outboxDir?: string;
  /** Message ids; tests pass a counter. */
  nextId?: () => string;
  /** Signs and checks simulated webhooks, Resend's way. Unset: every webhook is refused. */
  webhookSecret?: string;
  now?: () => number;
  /** Wait before each call answers (SIMULATIONS_DELAY_MS). */
  callDelayMs?: number;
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
      await simulatedWait(this.options.callDelayMs);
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
        // Written aside, then renamed into place: a reader polling the folder never sees half a file.
        const file = path.join(this.options.outboxDir, `${providerMessageId}.json`);
        await writeFile(`${file}.tmp`, JSON.stringify(sent, null, 2));
        await rename(`${file}.tmp`, file);
      }
      return { providerMessageId };
    });
  }

  readWebhook(request: IncomingWebhook): EmailWebhookEvent {
    const eventId = verifyWebhookSignature(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseWebhookBody(request.rawBody) as Partial<SimulatedWebhookBody>;
    const recipients = recipientsOf(body.recipients);
    if (body.type === "bounced") return body.permanent === false ? { kind: "ignored", eventId } : { kind: "bounced", eventId, recipients };
    if (body.type === "complained" || body.type === "unsuppressed") return { kind: body.type, eventId, recipients };
    return { kind: "ignored", eventId };
  }

  /** A signed webhook, as the provider would send it: for tests and local trials. */
  webhook(body: SimulatedWebhookBody, id = `sim_evt_${randomUUID()}`): IncomingWebhook {
    if (!this.options.webhookSecret) throw new Error("Simulated webhooks need webhookSecret");
    return signWebhook(JSON.stringify(body), this.options.webhookSecret, id, (this.options.now ?? Date.now)());
  }

  /** The emails sent to one address, oldest first. */
  sentTo(address: string): SimulatedEmail[] {
    return this.outbox.filter((email) => email.to === address);
  }
}
