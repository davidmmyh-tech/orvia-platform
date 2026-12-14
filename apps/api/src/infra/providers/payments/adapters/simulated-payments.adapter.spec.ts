import { describePaymentProviderContract } from "../../contract/payment-provider.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { createPaymentSlots } from "../payment-provider.registry";
import { SimulatedPaymentsProvider } from "./simulated-payments.adapter";

const SECRET = "test-payments-simulator-secret-not-real";
const NOW = Date.UTC(2026, 0, 5, 9);

for (const cardCountry of ["EG", "US"]) {
  describePaymentProviderContract(`simulated (${cardCountry} cards)`, (log) => {
    const provider = new SimulatedPaymentsProvider({ log, cardCountry, eventSecret: SECRET, now: () => NOW });
    return {
      provider,
      cardCountry,
      nextPayment: (outcome) => provider.willAnswer(outcome),
      settle: (id, result) => provider.settle(id, result),
      paymentEvent: (id, eventId) => provider.event({ type: "payment", providerPaymentId: id }, eventId),
      tampered: (event) => ({ ...event, rawBody: Buffer.from(event.rawBody.toString().replace("payment", "paymenT")) }),
    };
  });
}

describe("SimulatedPaymentsProvider", () => {
  const make = (now = NOW) => new SimulatedPaymentsProvider({ log: recordingLog(), cardCountry: "EG", eventSecret: SECRET, now: () => now });
  const purchase = { paymentId: "p1", amount: 100, currency: "EGP" as const, description: "test", saveCard: false };

  it("confirms at once by default, with no token unless asked", async () => {
    expect(await make().createCheckout(purchase)).toEqual({ status: "succeeded", providerPaymentId: expect.any(String), card: { brand: "test", last4: "4242", country: "EG" } });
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
    expect(() => new SimulatedPaymentsProvider({ log: recordingLog(), cardCountry: "EG" }).parseEvent(event)).toThrow(ProviderRejected);
    expect(make(NOW).parseEvent(event)).toEqual({ kind: "ignored", eventId: expect.any(String) });
  });

  it("reads a lost chargeback", () => {
    const provider = make();
    expect(provider.parseEvent(provider.event({ type: "chargeback_lost", providerPaymentId: "sim_pay_1", amount: 100 }, "e1"))).toEqual({ kind: "chargeback_lost", eventId: "e1", providerPaymentId: "sim_pay_1", amount: 100 });
  });
});

describe("createPaymentSlots", () => {
  it("fills each slot from config, with that region's card country, and leaves a disabled slot empty", async () => {
    const slots = createPaymentSlots({ SIMULATIONS_ENABLED: true, PAYMENTS_PROVIDER_SIMULATION_ENABLED: true, PAYMENTS_EGYPT_PROVIDER: "simulated", PAYMENTS_GLOBAL_PROVIDER: "disabled", PAYMENTS_SIMULATOR_SECRET: SECRET }, recordingLog());
    expect(slots.forSlot("global")).toBeNull();
    const paid = await slots.forSlot("egypt")!.createCheckout({ paymentId: "x", amount: 1, currency: "EGP", description: "t", saveCard: false });
    expect(paid.status === "succeeded" && paid.card.country).toBe("EG");
    expect(slots.byName("simulated")).toBe(slots.forSlot("egypt"));
    expect(slots.byName("paymob")).toBeNull();
  });
});
