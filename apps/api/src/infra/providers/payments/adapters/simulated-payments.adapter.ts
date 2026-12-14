import { simulatedWait } from "../../simulations";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import {
  type CardInfo,
  type IncomingPaymentEvent,
  type PaymentEvent,
  PaymentErrorCode,
  PaymentOperation,
  type PaymentOutcome,
  type PaymentProvider,
  type Purchase,
} from "../payment-provider.port";

/** What the next payment does. Tests set it; locally every payment succeeds. */
export type SimulatedOutcome = "succeed" | "fail" | "pending" | "foreign_card" | "unavailable";

/** The simulator's own event body: what a test (or a developer) sends to POST /v1/payments/events/simulated. */
export type SimulatedEventBody =
  | { type: "payment"; providerPaymentId: string }
  | { type: "chargeback_lost"; providerPaymentId: string; amount: number }
  | { type: "other" };

export interface SimulatedPaymentsOptions {
  log: ProviderLog;
  /** The country of the cards it reports: EG in the egypt slot, US in the global one. */
  cardCountry: string;
  /** Signs and checks simulated events. Unset: every event is refused. */
  eventSecret?: string;
  now?: () => number;
  /** Wait before each call answers (SIMULATIONS_DELAY_MS). */
  callDelayMs?: number;
}

const TOLERANCE_MS = 5 * 60 * 1000;
const H = { id: "x-simulator-event-id", time: "x-simulator-timestamp", signature: "x-simulator-signature" } as const;

interface Stored {
  outcome: PaymentOutcome;
  amount: number;
  refunded: number;
}

/**
 * Takes no money: a function, not a page (subscriptions-and-payments.md, The port and its slots).
 * Confirms every payment at once unless a test queued another outcome with `willAnswer`. Used
 * locally and in tests; production refuses it at start-up.
 */
export class SimulatedPaymentsProvider implements PaymentProvider {
  readonly name = "simulated";
  readonly simulated = true;
  private readonly queued: SimulatedOutcome[] = [];
  private readonly payments = new Map<string, Stored>();
  private readonly byPurchase = new Map<string, string>();
  /** Calls made, for tests: operation and our payment id. */
  readonly calls: { operation: string; paymentId?: string; token?: string; amount?: number }[] = [];

  constructor(private readonly options: SimulatedPaymentsOptions) {}

  /** Forgets queued outcomes and recorded calls: tests sharing one app start clean. */
  reset(): void {
    this.queued.length = 0;
    this.calls.length = 0;
  }

  /** The outcomes of the next payments, in order. */
  willAnswer(...outcomes: SimulatedOutcome[]): void {
    this.queued.push(...outcomes);
  }

  createCheckout(purchase: Purchase): Promise<PaymentOutcome> {
    this.calls.push({ operation: "checkout", paymentId: purchase.paymentId, amount: purchase.amount });
    return this.pay(PaymentOperation.checkout, purchase);
  }

  chargeSavedPaymentMethod(token: string, purchase: Purchase): Promise<PaymentOutcome> {
    this.calls.push({ operation: "charge", paymentId: purchase.paymentId, token, amount: purchase.amount });
    return this.pay(PaymentOperation.charge, purchase, token);
  }

  refund(providerPaymentId: string, amount: number, key: string): Promise<{ providerRefundId: string }> {
    this.calls.push({ operation: "refund", paymentId: providerPaymentId, amount });
    return this.call(PaymentOperation.refund, async () => {
      const stored = this.payments.get(providerPaymentId);
      if (!stored || stored.outcome.status !== "succeeded") throw new ProviderRejected(PaymentErrorCode.unknownPayment);
      const refundId = `sim_refund_${key}`;
      if (this.byPurchase.has(refundId)) return { providerRefundId: refundId };
      if (amount < 1 || stored.refunded + amount > stored.amount) throw new ProviderRejected(PaymentErrorCode.refundTooLarge);
      stored.refunded += amount;
      this.byPurchase.set(refundId, providerPaymentId);
      return { providerRefundId: refundId };
    });
  }

  getPayment(providerPaymentId: string): Promise<PaymentOutcome> {
    return this.call(PaymentOperation.getPayment, async () => {
      const stored = this.payments.get(providerPaymentId);
      if (!stored) throw new ProviderRejected(PaymentErrorCode.unknownPayment);
      return stored.outcome;
    });
  }

  /** A pending payment finishes, as if the customer completed (or abandoned) the provider's page. */
  settle(providerPaymentId: string, result: "succeeded" | "failed"): PaymentOutcome {
    const stored = this.payments.get(providerPaymentId);
    if (!stored) throw new Error(`No simulated payment ${providerPaymentId}`);
    stored.outcome = result === "succeeded" ? { status: "succeeded", providerPaymentId, card: this.card(), savedCardToken: `sim_card_${randomUUID()}` } : { status: "failed", providerPaymentId, failureCode: "card_declined" };
    return stored.outcome;
  }

  parseEvent(request: IncomingPaymentEvent): PaymentEvent {
    const eventId = this.verify(request);
    let body: Partial<SimulatedEventBody & { providerPaymentId: string; amount: number }>;
    try {
      body = JSON.parse(request.rawBody.toString("utf8")) as typeof body;
    } catch {
      throw new ProviderRejected(PaymentErrorCode.eventRefused, { provider: this.name });
    }
    if (body.type === "payment" && typeof body.providerPaymentId === "string") {
      const stored = this.payments.get(body.providerPaymentId);
      return stored ? { kind: "payment", eventId, outcome: stored.outcome } : { kind: "ignored", eventId };
    }
    if (body.type === "chargeback_lost" && typeof body.providerPaymentId === "string" && Number.isInteger(body.amount)) {
      return { kind: "chargeback_lost", eventId, providerPaymentId: body.providerPaymentId, amount: body.amount! };
    }
    return { kind: "ignored", eventId };
  }

  /** A signed event, as the provider would send it: for tests and local trials. */
  event(body: SimulatedEventBody, id = `sim_evt_${randomUUID()}`): IncomingPaymentEvent {
    const secret = this.options.eventSecret;
    if (!secret) throw new Error("Simulated events need eventSecret");
    const raw = JSON.stringify(body);
    const time = String(Math.floor(this.now() / 1000));
    return { rawBody: Buffer.from(raw), headers: { [H.id]: id, [H.time]: time, [H.signature]: sign(secret, id, time, raw) } };
  }

  private pay(operation: string, purchase: Purchase, token?: string): Promise<PaymentOutcome> {
    return this.call(operation, async () => {
      // The same purchase twice answers the first result: the provider's idempotency.
      const known = this.byPurchase.get(purchase.paymentId);
      if (known) return this.payments.get(known)!.outcome;

      const next = this.queued.shift() ?? "succeed";
      if (next === "unavailable") throw new ProviderUnavailable(ProviderErrorCode.unreachable, { retryable: false });
      const providerPaymentId = `sim_pay_${randomUUID()}`;
      const outcome: PaymentOutcome =
        next === "fail"
          ? { status: "failed", providerPaymentId, failureCode: "card_declined" }
          : next === "pending"
            ? { status: "pending", providerPaymentId }
            : {
                status: "succeeded",
                providerPaymentId,
                card: next === "foreign_card" ? { ...this.card(), country: this.options.cardCountry === "US" ? "EG" : "US" } : this.card(),
                ...(purchase.saveCard && !token ? { savedCardToken: `sim_card_${randomUUID()}` } : {}),
              };
      this.payments.set(providerPaymentId, { outcome, amount: purchase.amount, refunded: 0 });
      this.byPurchase.set(purchase.paymentId, providerPaymentId);
      return outcome;
    });
  }

  private card(): CardInfo {
    return { brand: "test", last4: "4242", country: this.options.cardCountry };
  }

  private call<T>(operation: string, attempt: () => Promise<T>): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      return attempt();
    });
  }

  private verify(request: IncomingPaymentEvent): string {
    const refuse = () => new ProviderRejected(PaymentErrorCode.eventRefused, { provider: this.name });
    const secret = this.options.eventSecret;
    const id = request.headers[H.id];
    const time = request.headers[H.time];
    const signature = request.headers[H.signature];
    if (!secret || !id || !time || !signature || !/^\d+$/.test(time)) throw refuse();
    if (Math.abs(this.now() - Number(time) * 1000) > TOLERANCE_MS) throw refuse();
    const expected = Buffer.from(sign(secret, id, time, request.rawBody.toString("utf8")));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw refuse();
    return id;
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }
}

const sign = (secret: string, id: string, time: string, body: string) => createHmac("sha256", secret).update(`${id}.${time}.${body}`).digest("hex");
