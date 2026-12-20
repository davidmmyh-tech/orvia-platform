import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { type GatewayKeys, type GatewayPayment, type IncomingGatewayMessage, type StoreGateway, StoreGatewayErrorCode, type StorePaymentRequest } from "../store-payments.port";

/** What the contract needs besides the adapter: keys its backend takes and refuses, and signed messages. */
export interface StoreGatewayContractSetup {
  gateway: StoreGateway;
  keys: GatewayKeys;
  refusedKeys: GatewayKeys;
  /** The payment is paid on the gateway's page. */
  pay(gatewayPaymentId: string): void;
  /** A message about this payment, signed with `keys`. */
  message(payment: GatewayPayment): IncomingGatewayMessage;
}

/** All a payment may carry: ids, a status and the amount. No card data, no shopper. */
const PAYMENT_KEYS = ["gatewayPaymentId", "status", "paymentId", "storeId", "orderId", "amount", "currency"];

let counter = 0;
const request = (): StorePaymentRequest => {
  counter += 1;
  return {
    paymentId: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    storeId: "00000000-0000-4000-8000-0000000000aa",
    orderId: `00000000-0000-4000-8000-${String(counter + 500).padStart(12, "0")}`,
    amount: 12_500,
    currency: "EGP",
    description: "test-store order TEST1",
    returnUrl: "https://test-store.example.test/order?ref=TEST1",
    messageUrl: "https://api.example.test/v1/store-payments/x/simulated/messages",
  };
};

/** One suite every store gateway adapter passes (docs/features/commerce/online-payment.md). */
export function describeStoreGatewayContract(name: string, setup: (log: ProviderLog) => StoreGatewayContractSetup) {
  describe(`${name}: store gateway contract`, () => {
    it("checks good keys and refuses others as keys refused", async () => {
      const contract = setup(recordingLog());
      await expect(contract.gateway.check(contract.keys)).resolves.toBeUndefined();
      await expect(contract.gateway.check(contract.refusedKeys)).rejects.toMatchObject({ errorCode: StoreGatewayErrorCode.keysRefused });
    });

    it("names at least one key field, and says which are secret", () => {
      const { gateway } = setup(recordingLog());
      expect(gateway.keyFields.length).toBeGreaterThan(0);
      for (const field of gateway.keyFields) expect(typeof field.secret).toBe("boolean");
    });

    it("starts a payment with a page to pay on, and the same payment id answers the same payment", async () => {
      const contract = setup(recordingLog());
      const asked = request();
      const first = await contract.gateway.start(contract.keys, asked);
      expect(first.payUrl).toMatch(/^https?:\/\//);
      expect(await contract.gateway.start(contract.keys, asked)).toEqual(first);
    });

    it("reads a payment back with our ids and its amount, and nothing about the card", async () => {
      const contract = setup(recordingLog());
      const asked = request();
      const { gatewayPaymentId } = await contract.gateway.start(contract.keys, asked);
      contract.pay(gatewayPaymentId);
      const payment = await contract.gateway.read(contract.keys, gatewayPaymentId);
      expect(payment).toMatchObject({ gatewayPaymentId, status: "paid", paymentId: asked.paymentId, storeId: asked.storeId, orderId: asked.orderId, amount: asked.amount, currency: asked.currency });
      for (const key of Object.keys(payment)) expect(PAYMENT_KEYS).toContain(key);
    });

    it("reads a signed message, and refuses one that is tampered with or signed with other keys", async () => {
      const contract = setup(recordingLog());
      const { gatewayPaymentId } = await contract.gateway.start(contract.keys, request());
      contract.pay(gatewayPaymentId);
      const payment = await contract.gateway.read(contract.keys, gatewayPaymentId);
      const message = contract.message(payment);
      expect(contract.gateway.readMessage(contract.keys, message)).toMatchObject({ kind: "payment", payment: { gatewayPaymentId, status: "paid" } });
      const tampered = { ...message, rawBody: Buffer.from(message.rawBody.toString().replace(String(payment.amount), String(payment.amount + 1))) };
      expect(() => contract.gateway.readMessage(contract.keys, tampered)).toThrow(ProviderRejected);
      expect(() => contract.gateway.readMessage(contract.refusedKeys, message)).toThrow(ProviderRejected);
    });

    it("never logs the keys", async () => {
      const log = recordingLog();
      const contract = setup(log);
      await contract.gateway.check(contract.keys);
      await contract.gateway.start(contract.keys, request());
      await contract.gateway.check(contract.refusedKeys).catch(() => undefined);
      for (const value of Object.values(contract.keys)) expect(log.text()).not.toContain(value);
    });
  });
}
