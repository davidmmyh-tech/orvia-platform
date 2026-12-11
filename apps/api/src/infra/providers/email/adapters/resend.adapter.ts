import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable, type ProviderError } from "../../provider-error";
import { EmailOperation, type EmailProvider, type OutgoingEmail, type SentEmail } from "../email-provider.port";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export interface ResendOptions {
  apiKey: string;
  /** For example `Orvia <hello@mail.example.com>`, on a domain verified in Resend. */
  from: string;
  replyTo?: string;
  log: ProviderLog;
  /** Tests pass a fake Resend; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
}

/** Resend's error body: `{ statusCode, name, message }`. Only `name` is used, and only for debug. */
interface ResendErrorBody {
  name?: unknown;
}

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
    const body = JSON.stringify({
      from: this.options.from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(this.options.replyTo ? { reply_to: this.options.replyTo } : {}),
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
