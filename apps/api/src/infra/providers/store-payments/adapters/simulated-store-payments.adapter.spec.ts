import { recordingLog } from "../../contract/recording-log";
import { describeStoreGatewayContract } from "../contract/store-payments.contract";
import { createStoreGateways } from "../store-payments.registry";
import { SimulatedStorePayments } from "./simulated-store-payments.adapter";

const KEYS = { secretKey: "sim_sk_test-store-key-not-real" };

describeStoreGatewayContract("simulated", (log) => {
  const gateway = new SimulatedStorePayments({ log });
  gateway.willAnswer("pending", "pending", "pending", "pending");
  return {
    gateway,
    keys: KEYS,
    refusedKeys: { secretKey: "sim_sk_refuse-test" },
    pay: (id) => gateway.settle(id, "paid"),
    message: (payment) => gateway.message(KEYS.secretKey, payment),
  };
});

describe("SimulatedStorePayments", () => {
  const request = { paymentId: "p1", storeId: "s1", orderId: "o1", amount: 100, currency: "EGP", description: "test", returnUrl: "http://test-store.localhost:3001/order", messageUrl: "http://localhost:4000/m" };

  it("pays at once by default, and sends the shopper straight back", async () => {
    const gateway = new SimulatedStorePayments({ log: recordingLog() });
    const started = await gateway.start(KEYS, request);
    expect(started.payUrl).toBe(request.returnUrl);
    expect(await gateway.read(KEYS, started.gatewayPaymentId)).toMatchObject({ status: "paid", amount: 100 });
  });

  it("answers the queued outcomes in order", async () => {
    const gateway = new SimulatedStorePayments({ log: recordingLog() });
    gateway.willAnswer("fail", "unavailable");
    const failed = await gateway.start(KEYS, request);
    expect((await gateway.read(KEYS, failed.gatewayPaymentId)).status).toBe("failed");
    await expect(gateway.start(KEYS, { ...request, paymentId: "p2" })).rejects.toMatchObject({ name: "ProviderUnavailable" });
  });

  it("refuses keys without the simulator's prefix", async () => {
    const gateway = new SimulatedStorePayments({ log: recordingLog() });
    await expect(gateway.check({ secretKey: "sk_live_x" })).rejects.toMatchObject({ errorCode: "store_payments_keys_refused" });
  });

  it("is offered only with both switches on", () => {
    expect(() => createStoreGateways({ SIMULATIONS_ENABLED: false, STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: true, STORE_PAYMENTS_PROVIDERS: ["simulated"] }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
    expect(createStoreGateways({ SIMULATIONS_ENABLED: true, STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: true, STORE_PAYMENTS_PROVIDERS: ["simulated"] }, recordingLog()).byName("simulated")?.simulated).toBe(true);
    expect(createStoreGateways({ SIMULATIONS_ENABLED: false, STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: false, STORE_PAYMENTS_PROVIDERS: [] }, recordingLog()).offered()).toEqual([]);
  });
});
