import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { describePaymentProviderContract } from "../contract/payment-provider.contract";
import { PaymentErrorCode, type Purchase } from "../payment-provider.port";
import { createPaymentAdapters } from "../payment-provider.registry";
import { signXPayEvent, XPAY_API_URL, XPayPaymentsProvider } from "./xpay.adapter";

const API_KEY = "sk_test_key_not_real";
const SECRET = "whsec_test_xpay_secret_not_real";
const NOW = Date.UTC(2026, 0, 5, 9);

interface FakeSession {
  id: string;
  status: "open" | "complete" | "expired";
  paymentStatus: "paid" | "unpaid";
  amountTotal: number;
  paymentIntentId: string | null;
  refunded: number;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const error = (status: number, type: string, code: string) => json(status, { error: { type, code, message: "Test", doc_url: "https://docs.example.test" }, request_id: "req_test_1" });

/**
 * xPay's API in memory, answering in the shapes recorded from its test mode on 2026-12-20
 * (docs/providers/xpay/README.md): sessions open on a hosted page, an idempotency key answers the
 * same session, refunds go by payment intent and never past what was paid.
 */
function fakeXPay() {
  const sessions = new Map<string, FakeSession>();
  const byKey = new Map<string, string>();
  const requests: Array<{ method: string; path: string; headers: Record<string, string>; body: Record<string, unknown> | null }> = [];
  let next: "fail" | null = null;
  /** Answers left that are a server error: enough for every retry of one call. */
  let down = 0;
  const session = (s: FakeSession) => ({ id: s.id, object: "checkout.session", status: s.status, paymentStatus: s.paymentStatus, currency: "EGP", amountTotal: s.amountTotal, url: `https://checkout.example.test/c/${s.id}`, paymentIntentId: s.paymentIntentId, livemode: false });

  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(XPAY_API_URL, "");
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    requests.push({ method: init?.method ?? "GET", path, headers, body });
    if (headers.authorization !== `Bearer ${API_KEY}`) return error(401, "authentication_error", "invalid_api_key");
    if (down > 0) {
      down -= 1;
      return error(503, "api_error", "api_error");
    }

    if (init?.method === "POST" && path === "/checkout/sessions") {
      const key = headers["idempotency-key"] ?? "";
      const known = byKey.get(key);
      if (known) return json(201, session(sessions.get(known)!));
      const items = body!.lineItems as Array<{ priceData: { unitAmount: number } }>;
      const created: FakeSession = { id: `cs_test_${sessions.size + 1}`, status: "open", paymentStatus: "unpaid", amountTotal: items[0]!.priceData.unitAmount, paymentIntentId: null, refunded: 0 };
      sessions.set(created.id, created);
      byKey.set(key, created.id);
      // A declined card on the hosted page: the session stays open, then expires unpaid.
      if (next === "fail") Object.assign(created, { status: "expired" });
      next = null;
      return json(201, session(created));
    }
    const expire = init?.method === "POST" ? /^\/checkout\/sessions\/([^/]+)\/expire$/.exec(path) : null;
    if (expire) {
      const found = sessions.get(decodeURIComponent(expire[1]!));
      if (!found) return error(404, "invalid_request_error", "resource_missing");
      // Only an open session expires.
      if (found.status !== "open") return error(409, "invalid_request_error", "session_not_open");
      found.status = "expired";
      return json(200, session(found));
    }
    const read = /^\/checkout\/sessions\/([^/]+)$/.exec(path);
    if (read) {
      const found = sessions.get(decodeURIComponent(read[1]!));
      return found ? json(200, session(found)) : error(404, "invalid_request_error", "resource_missing");
    }
    if (init?.method === "POST" && path === "/refunds") {
      const found = [...sessions.values()].find((s) => s.paymentIntentId === body!.paymentIntentId);
      if (!found) return error(404, "invalid_request_error", "resource_missing");
      const amount = Number(body!.amount);
      if (found.refunded + amount > found.amountTotal) return error(400, "invalid_request_error", "amount_too_large");
      found.refunded += amount;
      return json(200, { id: `re_test_${found.refunded}`, object: "refund", amount, status: "succeeded" });
    }
    return error(404, "invalid_request_error", "resource_missing");
  }) as typeof globalThis.fetch;

  return {
    fetch,
    requests,
    willAnswer: (outcome: "fail" | "unavailable" | "pending") => {
      if (outcome === "unavailable") down = 3;
      else next = outcome === "fail" ? "fail" : null;
    },
    settle: (id: string, result: "succeeded" | "failed") => {
      const found = sessions.get(id)!;
      Object.assign(found, result === "succeeded" ? { status: "complete", paymentStatus: "paid", paymentIntentId: `pi_test_${id}` } : { status: "expired" });
    },
  };
}

const noSleep = async () => undefined;
const xpay = (fake = fakeXPay(), log: ProviderLog = recordingLog(), now = NOW) => new XPayPaymentsProvider({ apiKey: API_KEY, webhookSecret: SECRET, log, fetch: fake.fetch, sleep: noSleep, now: () => now });

/** An event as xPay sends it (https://docs.xpay.app/en/integrate/webhooks/event-reference), trimmed. */
const event = (type: string, object: object, id = "evt_test_1", at = NOW) =>
  signXPayEvent(JSON.stringify({ id, object: "event", api_version: "2026-12-10", created: new Date(at).toISOString(), type, livemode: false, data: { object }, request: null }), SECRET, at);

describePaymentProviderContract("xpay", (log) => {
  const fake = fakeXPay();
  return {
    provider: xpay(fake, log),
    nextPayment: (outcome) => fake.willAnswer(outcome),
    settle: (id, result) => fake.settle(id, result),
    paymentEvent: (id, eventId) => event("checkout.session.completed", { id, object: "checkout.session", status: "complete", paymentStatus: "paid" }, eventId),
    tampered: (signed) => ({ ...signed, rawBody: Buffer.from(signed.rawBody.toString().replace("completed", "complete_")) }),
  };
});

describe("XPayPaymentsProvider", () => {
  const purchase: Purchase = { paymentId: "test-payment-1", amount: 34_900, currency: "EGP", description: "Orvistra: Test starter, 1 month", returnUrl: "https://app.example.test/accounts/a1/billing/payments/test-payment-1", checkoutMinutes: 1380 };

  it("opens a card-only hosted checkout that comes back to the payment's page, keyed by our payment id", async () => {
    const fake = fakeXPay();
    const outcome = await xpay(fake).createCheckout(purchase);
    expect(outcome).toEqual({ status: "pending", providerPaymentId: "cs_test_1", checkoutUrl: "https://checkout.example.test/c/cs_test_1" });
    const [sent] = fake.requests;
    expect(sent).toMatchObject({ method: "POST", path: "/checkout/sessions", headers: { "idempotency-key": "test-payment-1" } });
    expect(sent!.body).toEqual({
      afterCompletion: { type: "redirect", redirect: { url: purchase.returnUrl } },
      lineItems: [{ priceData: { currency: "EGP", unitAmount: 34_900, productData: { name: purchase.description } }, quantity: 1 }],
      metadata: { paymentId: "test-payment-1" },
      expiresAfterMinutes: 1380,
      paymentMethodTypes: ["card"],
    });
  });

  it("reads a session complete but unpaid (paid later) as pending, and an expired one as failed", async () => {
    const fake = fakeXPay();
    const provider = xpay(fake);
    const { providerPaymentId } = await provider.createCheckout(purchase);
    const completedUnpaid = event("checkout.session.completed", { id: providerPaymentId, status: "complete", paymentStatus: "unpaid" });
    expect(provider.parseEvent(completedUnpaid)).toEqual({ kind: "payment", eventId: "evt_test_1", outcome: { status: "pending", providerPaymentId } });
    expect(provider.parseEvent(event("checkout.session.async_payment_succeeded", { id: providerPaymentId }, "evt_test_2"))).toMatchObject({ outcome: { status: "succeeded" } });
    expect(provider.parseEvent(event("checkout.session.expired", { id: providerPaymentId }, "evt_test_3"))).toMatchObject({ outcome: { status: "failed", failureCode: "checkout_expired" } });
    expect(provider.parseEvent(event("payment_intent.succeeded", { id: "pi_test_1" }, "evt_test_4"))).toEqual({ kind: "ignored", eventId: "evt_test_4" });
    fake.settle(providerPaymentId, "failed");
    expect(await provider.getPayment(providerPaymentId)).toEqual({ status: "failed", providerPaymentId, failureCode: "checkout_expired" });
  });

  it("refuses events older than 5 minutes, unsigned, or with no secret set", () => {
    const signed = event("checkout.session.completed", { id: "cs_test_1", paymentStatus: "paid" });
    expect(() => xpay(fakeXPay(), recordingLog(), NOW + 6 * 60_000).parseEvent(signed)).toThrow(ProviderRejected);
    expect(() => xpay().parseEvent({ ...signed, headers: {} })).toThrow(expect.objectContaining({ errorCode: PaymentErrorCode.eventRefused }));
    const noSecret = new XPayPaymentsProvider({ apiKey: API_KEY, log: recordingLog(), now: () => NOW });
    expect(() => noSecret.parseEvent(signed)).toThrow(ProviderRejected);
  });

  it("refunds by the session's payment intent, with our key, and refuses one it does not know", async () => {
    const fake = fakeXPay();
    const provider = xpay(fake);
    const { providerPaymentId } = await provider.createCheckout(purchase);
    fake.settle(providerPaymentId, "succeeded");
    expect(await provider.refund(providerPaymentId, 20_000, "refund-1")).toEqual({ providerRefundId: "re_test_20000" });
    expect(fake.requests.at(-1)).toMatchObject({ path: "/refunds", headers: { "idempotency-key": "refund-1" }, body: { paymentIntentId: `pi_test_${providerPaymentId}`, amount: 20_000 } });
    await expect(provider.refund(providerPaymentId, 20_000, "refund-2")).rejects.toMatchObject({ errorCode: PaymentErrorCode.refundTooLarge });
    await expect(provider.refund("cs_test_unknown", 1, "refund-3")).rejects.toMatchObject({ errorCode: PaymentErrorCode.unknownPayment });
  });

  it("maps a wrong key to a refusal and a server error to unavailable, after its retries", async () => {
    const wrong = new XPayPaymentsProvider({ apiKey: "sk_test_wrong", log: recordingLog(), fetch: fakeXPay().fetch, sleep: noSleep });
    await expect(wrong.getPayment("cs_test_1")).rejects.toMatchObject({ errorCode: ProviderErrorCode.authFailed, vendorCode: "invalid_api_key" });
    const fake = fakeXPay();
    fake.willAnswer("unavailable");
    const provider = new XPayPaymentsProvider({ apiKey: API_KEY, log: recordingLog(), fetch: fake.fetch, sleep: noSleep, policy: { attempts: 1 } });
    await expect(provider.createCheckout(purchase)).rejects.toBeInstanceOf(ProviderUnavailable);
  });

  it("is built from config, with its key", () => {
    const config = { SIMULATIONS_ENABLED: false, PAYMENTS_PROVIDER_SIMULATION_ENABLED: false, PAYMENTS_SIMULATOR_SECRET: undefined, PAYMENTS_PROVIDER: "xpay" as const };
    const adapters = createPaymentAdapters({ ...config, PAYMENTS_PROVIDER_API_KEY: API_KEY }, recordingLog());
    expect(adapters.active?.name).toBe("xpay");
    expect(adapters.byName("xpay")).toBe(adapters.active);
    expect(() => createPaymentAdapters(config, recordingLog())).toThrow();
  });
});
