import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import {
  type GatewayKeyField,
  type GatewayKeys,
  type GatewayMessage,
  type GatewayPayment,
  type IncomingGatewayMessage,
  type StoreGateway,
  StoreGatewayErrorCode,
  StoreGatewayOperation,
  type StorePaymentRequest,
} from "../store-payments.port";

/** What the next payment does. Locally every payment is paid at once, as if the shopper paid on the gateway's page. */
export type SimulatedStorePayment = "pay" | "pending" | "fail" | "unavailable";

/** Keys the simulator accepts: `sim_sk_` and anything. One with `refuse` in it is refused, as a withdrawn key would be. */
export const SIMULATED_KEY_PREFIX = "sim_sk_";

const SIGNATURE = "x-simulator-signature";

/**
 * A pretend gateway: takes no money and has no page. Its "page" is the return address itself, and
 * it keeps payments in this process only, so another process (the worker) knows none of them.
 * Used locally and in tests; refused in production with every simulator.
 */
export class SimulatedStorePayments implements StoreGateway {
  readonly name = "simulated";
  readonly simulated = true;
  readonly keyFields: readonly GatewayKeyField[] = [{ name: "secretKey", secret: true }];
  private readonly queued: SimulatedStorePayment[] = [];
  private readonly payments = new Map<string, GatewayPayment>();
  /** Calls made, for tests: the operation and our payment id. Never the keys. */
  readonly calls: { operation: string; paymentId?: string }[] = [];

  constructor(private readonly options: { log: ProviderLog; callDelayMs?: number }) {}

  /** Forgets queued outcomes, payments and calls: tests sharing one app start clean. */
  reset(): void {
    this.queued.length = 0;
    this.calls.length = 0;
    this.payments.clear();
  }

  /** The outcomes of the next payments, in order. */
  willAnswer(...outcomes: SimulatedStorePayment[]): void {
    this.queued.push(...outcomes);
  }

  check(keys: GatewayKeys): Promise<void> {
    this.calls.push({ operation: "check" });
    return this.call(StoreGatewayOperation.check, async () => {
      this.secretOf(keys);
    });
  }

  start(keys: GatewayKeys, request: StorePaymentRequest): Promise<{ gatewayPaymentId: string; payUrl: string }> {
    this.calls.push({ operation: "start", paymentId: request.paymentId });
    return this.call(StoreGatewayOperation.start, async () => {
      this.secretOf(keys);
      const known = [...this.payments.values()].find((payment) => payment.paymentId === request.paymentId);
      if (known) return { gatewayPaymentId: known.gatewayPaymentId, payUrl: request.returnUrl };
      const next = this.queued.shift() ?? "pay";
      if (next === "unavailable") throw new ProviderUnavailable(ProviderErrorCode.unreachable, { retryable: false });
      const gatewayPaymentId = `sim_pay_${randomUUID()}`;
      const status = next === "pay" ? "paid" : next === "fail" ? "failed" : "pending";
      this.payments.set(gatewayPaymentId, { gatewayPaymentId, status, paymentId: request.paymentId, storeId: request.storeId, orderId: request.orderId, amount: request.amount, currency: request.currency });
      return { gatewayPaymentId, payUrl: request.returnUrl };
    });
  }

  read(keys: GatewayKeys, gatewayPaymentId: string): Promise<GatewayPayment> {
    this.calls.push({ operation: "read" });
    return this.call(StoreGatewayOperation.read, async () => {
      this.secretOf(keys);
      const payment = this.payments.get(gatewayPaymentId);
      if (!payment) throw new ProviderRejected(StoreGatewayErrorCode.unknownPayment);
      return { ...payment };
    });
  }

  readMessage(keys: GatewayKeys, message: IncomingGatewayMessage): GatewayMessage {
    const refuse = () => new ProviderRejected(StoreGatewayErrorCode.messageRefused, { provider: this.name });
    const secret = keys.secretKey;
    const signature = message.headers[SIGNATURE];
    if (!secret || !signature) throw refuse();
    const expected = Buffer.from(sign(secret, message.rawBody));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw refuse();
    let body: { id?: unknown; payment?: Partial<GatewayPayment> };
    try {
      body = JSON.parse(message.rawBody.toString("utf8")) as typeof body;
    } catch {
      throw refuse();
    }
    if (typeof body.id !== "string") throw refuse();
    const payment = body.payment;
    if (!payment || typeof payment.gatewayPaymentId !== "string" || typeof payment.paymentId !== "string") return { kind: "ignored", messageId: body.id };
    return { kind: "payment", messageId: body.id, payment: payment as GatewayPayment };
  }

  /** A pending payment finishes, or a paid one is refunded in the gateway, as the merchant or the shopper did it there. */
  settle(gatewayPaymentId: string, status: GatewayPayment["status"]): GatewayPayment {
    const payment = this.payments.get(gatewayPaymentId);
    if (!payment) throw new Error(`No simulated payment ${gatewayPaymentId}`);
    payment.status = status;
    return { ...payment };
  }

  /** The payment started for our payment id, for tests. */
  paymentFor(paymentId: string): GatewayPayment | null {
    return [...this.payments.values()].find((payment) => payment.paymentId === paymentId) ?? null;
  }

  /** A message as the gateway would send it, signed with the store's key: for tests and local trials. */
  message(secretKey: string, payment: GatewayPayment, id = `sim_msg_${randomUUID()}`): IncomingGatewayMessage {
    const rawBody = Buffer.from(JSON.stringify({ id, payment }));
    return { rawBody, headers: { [SIGNATURE]: sign(secretKey, rawBody) } };
  }

  private secretOf(keys: GatewayKeys): string {
    const secret = keys.secretKey;
    if (!secret?.startsWith(SIMULATED_KEY_PREFIX) || secret.includes("refuse")) throw new ProviderRejected(StoreGatewayErrorCode.keysRefused, { provider: this.name });
    return secret;
  }

  private call<T>(operation: string, attempt: () => Promise<T>): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      return attempt();
    });
  }
}

const sign = (secret: string, body: Buffer) => createHmac("sha256", secret).update(body).digest("hex");
