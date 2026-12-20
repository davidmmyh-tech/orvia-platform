import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable, type ProviderError } from "../../provider-error";
import { EmailOperation, type EmailProvider, type EmailWebhookEvent, type IncomingWebhook, type OutgoingEmail, type SentEmail } from "../email-provider.port";
import { parseWebhookBody, recipientsOf, verifyWebhookSignature } from "./webhook-signature";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export interface ResendOptions {
  apiKey: string;
  /** For example `Orvistra <hello@mail.example.com>`, on a domain verified in Resend. */
  from: string;
  replyTo?: string;
  /** The address emails sent for a store come from. Unset: the address in `from`. */
  storesFrom?: string;
  /** The webhook's signing secret (`whsec_…`), from the webhook's page in Resend. Unset: every webhook is refused. */
  webhookSecret?: string;
  log: ProviderLog;
  /** Tests pass a fake Resend; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
  now?: () => number;
}

/** Resend's error body: `{ statusCode, name, message }`. Only `name` is used, and only for debug. */
interface ResendErrorBody {
  name?: unknown;
}

/** The address in `Name <address>`, or the whole value when it is a bare address. */
const addressOf = (from: string): string => /<([^>]+)>/.exec(from)?.[1] ?? from;
/** `"Store name" <address>`: the name is a merchant's, so quotes, brackets and line breaks are taken out. */
export const storeFrom = (name: string, address: string): string => `"${name.replace(/["<>\\\r\n]/g, "").trim().slice(0, 80) || "Store"}" <${address}>`;

/** Quota errors also answer 429, but retrying within seconds will not help. */
const QUOTA_ERRORS = new Set(["daily_quota_exceeded", "monthly_quota_exceeded"]);

/**
 * Resend over its HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * The only file that talks to Resend. Sends with an Idempotency-Key, so a retry never sends twice.
 */
export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";
  private readonly fetch: typeof fetch;

  constructor(private readonly options: ResendOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  send(email: OutgoingEmail): Promise<SentEmail> {
    const replyTo = email.sender ? email.sender.replyTo : this.options.replyTo;
    const body = JSON.stringify({
      from: email.sender ? storeFrom(email.sender.name, this.options.storesFrom ?? addressOf(this.options.from)) : this.options.from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      tags: [{ name: "template", value: email.template }],
    });
    const { log, sleep, policy } = this.options;

    return callProvider({ provider: this.name, operation: EmailOperation.send, log, sleep, policy }, async (signal) => {
      const res = await this.fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          "content-type": "application/json",
          "idempotency-key": email.idempotencyKey,
        },
        body,
        signal,
      });
      if (!res.ok) throw errorFor(res.status, (await res.json().catch(() => ({}))) as ResendErrorBody);

      const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
      if (typeof data?.id !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return { providerMessageId: data.id };
    });
  }

  /**
   * Reads Resend's webhooks: a permanent bounce, a spam complaint, or an address taken off Resend's
   * own suppression list. Temporary bounces and every other event are `ignored`.
   */
  readWebhook(request: IncomingWebhook): EmailWebhookEvent {
    const eventId = verifyWebhookSignature(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseWebhookBody(request.rawBody) as ResendWebhookBody;
    switch (body.type) {
      case "email.bounced":
        // Permanent, Transient or Undetermined (https://resend.com/docs/dashboard/emails/email-bounces).
        return body.data?.bounce?.type === "Permanent" ? { kind: "bounced", eventId, recipients: recipientsOf(body.data.to) } : { kind: "ignored", eventId };
      case "email.complained":
        return { kind: "complained", eventId, recipients: recipientsOf(body.data?.to) };
      case "suppression.removed":
        return { kind: "unsuppressed", eventId, recipients: recipientsOf(body.data?.email) };
      default:
        return { kind: "ignored", eventId };
    }
  }
}

/** Resend's webhook body (https://resend.com/docs/webhooks/event-types). Only what we read. */
interface ResendWebhookBody {
  type?: unknown;
  data?: { to?: unknown; email?: unknown; bounce?: { type?: unknown } };
}

function errorFor(status: number, body: ResendErrorBody): ProviderError {
  const vendorCode = typeof body.name === "string" ? body.name : undefined;
  const options = { vendorCode };
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, options);
  if (status === 429) {
    return new ProviderUnavailable(ProviderErrorCode.rateLimited, { ...options, retryable: !QUOTA_ERRORS.has(vendorCode ?? "") });
  }
  // The same idempotency key is still being sent by an earlier attempt.
  if (status === 409 && vendorCode === "concurrent_idempotent_requests") return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}409`, options);
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, options);
  if (status >= 400) return new ProviderRejected(ProviderErrorCode.invalidRequest, options);
  return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { ...options, retryable: false });
}
