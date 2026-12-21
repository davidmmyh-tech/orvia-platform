import { createHmac, timingSafeEqual } from "node:crypto";
import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable, type ProviderError } from "../../provider-error";
import { CHECKOUT_CANCELED, type IncomingPaymentEvent, PaymentErrorCode, type PaymentEvent, PaymentOperation, type PaymentOutcome, type PaymentProvider, type Purchase } from "../payment-provider.port";

export const XPAY_API_URL = "https://api.xpay.app";

/** Events older or newer than this are refused (https://docs.xpay.app/en/integrate/webhooks/verifying-signatures). */
export const XPAY_EVENT_TOLERANCE_MS = 5 * 60 * 1000;

export interface XPayOptions {
  /** The secret key (`sk_test_…` or `sk_live_…`): the key alone picks test or live mode. */
  apiKey: string;
  /** The webhook endpoint's signing secret (`whsec_…`), from xPay's dashboard. Unset: every event is refused. */
  webhookSecret?: string;
  log: ProviderLog;
  /** Tests pass a fake xPay; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
  now?: () => number;
}

/** A checkout session, only what we read (https://docs.xpay.app/en/api-reference/checkout-sessions/getCheckoutSession). */
interface XPaySession {
  id?: unknown;
  url?: unknown;
  status?: unknown;
  paymentStatus?: unknown;
  paymentIntentId?: unknown;
}

/** xPay's error body: `{ error: { type, code, message }, request_id }`. Only `code` is kept, for debug. */
interface XPayErrorBody {
  error?: { code?: unknown };
}

const refused = () => new ProviderRejected(PaymentErrorCode.eventRefused);

/**
 * xPay over its HTTP API (https://docs.xpay.app/en/api-reference), the one payments provider (plan 13, stage 3; plan 14).
 * The only file that talks to xPay. A payment is a hosted checkout session: we send the owner to its
 * page and learn the result by signed event, or by asking (reconciliation). Card only, so every
 * payment is decided on that page; nothing about the card ever reaches us (plan 13).
 */
export class XPayPaymentsProvider implements PaymentProvider {
  readonly name = "xpay";
  readonly simulated = false;
  private readonly fetch: typeof fetch;

  constructor(private readonly options: XPayOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  createCheckout(purchase: Purchase): Promise<PaymentOutcome> {
    const body = {
      afterCompletion: { type: "redirect", redirect: { url: purchase.returnUrl } },
      lineItems: [{ priceData: { currency: purchase.currency, unitAmount: purchase.amount, productData: { name: purchase.description } }, quantity: 1 }],
      metadata: { paymentId: purchase.paymentId },
      expiresAfterMinutes: purchase.checkoutMinutes,
      paymentMethodTypes: ["card"],
    };
    // Our payment id is the idempotency key: a retried call answers the same session.
    return this.call(PaymentOperation.checkout, "POST", "/checkout/sessions", body, purchase.paymentId, (session) => outcomeOf(session));
  }

  getPayment(providerPaymentId: string): Promise<PaymentOutcome> {
    return this.call(PaymentOperation.getPayment, "GET", `/checkout/sessions/${encodeURIComponent(providerPaymentId)}`, undefined, undefined, (session) => outcomeOf(session));
  }

  /**
   * Expires the session (https://docs.xpay.app/en/api-reference/checkout-sessions/expireCheckoutSession):
   * nothing can be paid on it after. Only an open session expires; any other (paid, or expired
   * already) answers 409, and is read for where it ended.
   */
  async closeCheckout(providerPaymentId: string): Promise<PaymentOutcome> {
    const path = `/checkout/sessions/${encodeURIComponent(providerPaymentId)}`;
    try {
      const outcome = await this.call(PaymentOperation.closeCheckout, "POST", `${path}/expire`, undefined, undefined, (session) => outcomeOf(session));
      return outcome.status === "failed" ? { ...outcome, failureCode: CHECKOUT_CANCELED } : outcome;
    } catch (error) {
      if (!(error instanceof ProviderRejected && error.errorCode === PaymentErrorCode.checkoutNotOpen)) throw error;
      return this.getPayment(providerPaymentId);
    }
  }

  /** A refund is made against the session's payment intent; `amount` in the smallest unit. */
  async refund(providerPaymentId: string, amount: number, key: string): Promise<{ providerRefundId: string }> {
    const intent = await this.call(PaymentOperation.refund, "GET", `/checkout/sessions/${encodeURIComponent(providerPaymentId)}`, undefined, undefined, (session) => session.paymentIntentId);
    if (typeof intent !== "string") throw new ProviderRejected(PaymentErrorCode.unknownPayment);
    return this.call(PaymentOperation.refund, "POST", "/refunds", { paymentIntentId: intent, amount }, key, (refund) => {
      if (typeof refund.id !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return { providerRefundId: refund.id };
    });
  }

  /**
   * Reads a checkout session's events. Card payments end in `checkout.session.completed` (paid) or
   * `checkout.session.expired`; the async ones are read too, should a later method be offered.
   * Every other event is `ignored`. xPay documents no dispute event, so none is read.
   */
  parseEvent(request: IncomingPaymentEvent): PaymentEvent {
    this.verify(request);
    let event: { id?: unknown; type?: unknown; data?: { object?: XPaySession } };
    try {
      event = JSON.parse(request.rawBody.toString("utf8")) as typeof event;
    } catch {
      throw refused();
    }
    if (typeof event.id !== "string") throw refused();
    const eventId = event.id;
    const session = event.data?.object;
    const id = typeof session?.id === "string" ? session.id : null;
    if (!id) return { kind: "ignored", eventId };
    switch (event.type) {
      case "checkout.session.completed":
        return { kind: "payment", eventId, outcome: session?.paymentStatus === "paid" ? { status: "succeeded", providerPaymentId: id } : { status: "pending", providerPaymentId: id } };
      case "checkout.session.async_payment_succeeded":
        return { kind: "payment", eventId, outcome: { status: "succeeded", providerPaymentId: id } };
      case "checkout.session.async_payment_failed":
        return { kind: "payment", eventId, outcome: { status: "failed", providerPaymentId: id, failureCode: "payment_failed" } };
      case "checkout.session.expired":
        return { kind: "payment", eventId, outcome: { status: "failed", providerPaymentId: id, failureCode: "checkout_expired" } };
      default:
        return { kind: "ignored", eventId };
    }
  }

  /** `XPay-Signature: t=<unix seconds>,v1=<hex>`: HMAC-SHA256 of `<t>.<raw body>` with the endpoint's secret, within 5 minutes. */
  private verify(request: IncomingPaymentEvent): void {
    const secret = this.options.webhookSecret;
    const header = request.headers["xpay-signature"];
    if (!secret || !header) throw refused();
    const fields = new Map<string, string[]>();
    for (const part of header.split(",")) {
      const [name, value] = part.trim().split("=", 2);
      if (name && value) fields.set(name, [...(fields.get(name) ?? []), value]);
    }
    const timestamp = fields.get("t")?.[0];
    if (!timestamp || !/^\d{1,12}$/.test(timestamp)) throw refused();
    if (Math.abs((this.options.now ?? Date.now)() - Number(timestamp) * 1000) > XPAY_EVENT_TOLERANCE_MS) throw refused();
    const expected = signatureOf(secret, timestamp, request.rawBody);
    const matches = (fields.get("v1") ?? []).some((value) => {
      const given = Buffer.from(value, "hex");
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
    if (!matches) throw refused();
  }

  private call<T>(operation: string, method: "GET" | "POST", path: string, body: object | undefined, idempotencyKey: string | undefined, read: (answer: XPaySession & Record<string, unknown>) => T): Promise<T> {
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation, log, sleep, policy }, async (signal) => {
      const res = await this.fetch(`${XPAY_API_URL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          ...(body ? { "content-type": "application/json" } : {}),
          ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });
      if (!res.ok) throw errorFor(res.status, (await res.json().catch(() => ({}))) as XPayErrorBody, path);
      const answer = (await res.json().catch(() => null)) as (XPaySession & Record<string, unknown>) | null;
      if (!answer || typeof answer !== "object") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return read(answer);
    });
  }
}

/** Signs as xPay does: for tests, and for the live checks in docs/providers/xpay. */
export function signXPayEvent(body: string, secret: string, now: number): IncomingPaymentEvent {
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = Buffer.from(body);
  return { rawBody, headers: { "xpay-signature": `t=${timestamp},v1=${signatureOf(secret, timestamp, rawBody).toString("hex")}`, "content-type": "application/json" } };
}

function signatureOf(secret: string, timestamp: string, body: Buffer): Buffer {
  return createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest();
}

/**
 * A session in our words. `complete` is not `paid` (Fawry is paid later), so only `paymentStatus`
 * says succeeded; an expired session failed. Anything else is still on its page.
 */
function outcomeOf(session: XPaySession): PaymentOutcome {
  if (typeof session.id !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
  if (session.paymentStatus === "paid") return { status: "succeeded", providerPaymentId: session.id };
  if (session.status === "expired") return { status: "failed", providerPaymentId: session.id, failureCode: "checkout_expired" };
  return { status: "pending", providerPaymentId: session.id, ...(typeof session.url === "string" ? { checkoutUrl: session.url } : {}) };
}

function errorFor(status: number, body: XPayErrorBody, path: string): ProviderError {
  const vendorCode = typeof body.error?.code === "string" ? body.error.code : undefined;
  const options = { vendorCode };
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, options);
  if (status === 404) return new ProviderRejected(PaymentErrorCode.unknownPayment, options);
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, options);
  // Expiring a session that is no longer open: an answer, not a reason to try again.
  if (status === 409 && path.endsWith("/expire")) return new ProviderRejected(PaymentErrorCode.checkoutNotOpen, options);
  // The same idempotency key is still being handled by an earlier attempt.
  if (status === 409 && path !== "/refunds") return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}409`, options);
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, options);
  if (path === "/refunds" && status === 400 && vendorCode && /amount|refunded/.test(vendorCode)) return new ProviderRejected(PaymentErrorCode.refundTooLarge, options);
  if (status >= 400) return new ProviderRejected(ProviderErrorCode.invalidRequest, options);
  return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { ...options, retryable: false });
}
