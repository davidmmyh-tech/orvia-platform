import { describePaymentProviderContract } from "../contract/payment-provider.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { createPaymentAdapters } from "../payment-provider.registry";
import { SimulatedPaymentsProvider } from "./simulated-payments.adapter";

const SECRET = "test-payments-simulator-secret-not-real";
const NOW = Date.UTC(2026, 0, 5, 9);

describePaymentProviderContract("simulated", (log) => {
  const provider = new SimulatedPaymentsProvider({ log, eventSecret: SECRET, now: () => NOW });
  return {
    provider,
    nextPayment: (outcome) => provider.willAnswer(outcome),
    settle: (id, result) => provider.settle(id, result),
    paymentEvent: (id, eventId) => provider.event({ type: "payment", providerPaymentId: id }, eventId),
    tampered: (event) => ({ ...event, rawBody: Buffer.from(event.rawBody.toString().replace("payment", "paymenT")) }),
  };
});

describe("SimulatedPaymentsProvider", () => {
  const make = (now = NOW) => new SimulatedPaymentsProvider({ log: recordingLog(), eventSecret: SECRET, now: () => now });
  const purchase = { paymentId: "p1", amount: 100, currency: "EGP" as const, description: "test", returnUrl: "https://app.example.test/return", checkoutMinutes: 1380 };

  it("confirms at once by default", async () => {
    expect(await make().createCheckout(purchase)).toEqual({ status: "succeeded", providerPaymentId: expect.any(String) });
  });

  it("answers the queued outcomes in order, then succeeds again", async () => {
    const provider = make();
    provider.willAnswer("fail", "pending");
    const answers = [];
    for (const id of ["a", "b", "c"]) answers.push((await provider.createCheckout({ ...purchase, paymentId: id })).status);
    expect(answers).toEqual(["failed", "pending", "succeeded"]);
  });

  it("refuses an event older than 5 minutes, and any event without a secret", () => {
    const event = make(NOW).event({ type: "other" });
    expect(() => make(NOW + 6 * 60_000).parseEvent(event)).toThrow(ProviderRejected);
    expect(() => new SimulatedPaymentsProvider({ log: recordingLog() }).parseEvent(event)).toThrow(ProviderRejected);
    expect(make(NOW).parseEvent(event)).toEqual({ kind: "ignored", eventId: expect.any(String) });
  });

  it("reads a lost chargeback", () => {
    const provider = make();
    expect(provider.parseEvent(provider.event({ type: "chargeback_lost", providerPaymentId: "sim_pay_1", amount: 100 }, "e1"))).toEqual({ kind: "chargeback_lost", eventId: "e1", providerPaymentId: "sim_pay_1", amount: 100 });
  });
});

describe("createPaymentAdapters", () => {
  it("builds the configured adapter, and none when payments are disabled", async () => {
    const config = { SIMULATIONS_ENABLED: true, PAYMENTS_PROVIDER_SIMULATION_ENABLED: true, PAYMENTS_SIMULATOR_SECRET: SECRET };
    expect(createPaymentAdapters({ ...config, PAYMENTS_PROVIDER: "disabled" }, recordingLog()).active).toBeNull();
    const adapters = createPaymentAdapters({ ...config, PAYMENTS_PROVIDER: "simulated" }, recordingLog());
    const paid = await adapters.active!.createCheckout({ paymentId: "x", amount: 1, currency: "EGP", description: "t", returnUrl: "https://app.example.test/return", checkoutMinutes: 1380 });
    expect(paid.status).toBe("succeeded");
    expect(adapters.byName("simulated")).toBe(adapters.active);
    expect(adapters.byName("other")).toBeNull();
  });
});
