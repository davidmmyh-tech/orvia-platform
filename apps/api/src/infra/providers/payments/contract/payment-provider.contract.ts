import type { ProviderLog } from "../../call-provider";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { CHECKOUT_CANCELED, type IncomingPaymentEvent, PaymentErrorCode, PaymentOperation, type PaymentOutcome, type PaymentProvider, type Purchase } from "../payment-provider.port";
import { recordingLog } from "../../contract/recording-log";

/**
 * What the contract needs besides the adapter: a way to make its backend (the simulator itself,
 * or a fake vendor API) answer the next payment a given way, and to send a signed event.
 */
export interface PaymentContractSetup {
  provider: PaymentProvider;
  /** The next payment fails, stays pending, or the provider is down. */
  nextPayment(outcome: "fail" | "pending" | "unavailable"): void;
  /** A pending payment finishes. */
  settle(providerPaymentId: string, result: "succeeded" | "failed"): void;
  /** A correctly signed event telling that this payment changed. */
  paymentEvent(providerPaymentId: string, eventId: string): IncomingPaymentEvent;
  /** The same event with its signature broken. */
  tampered(event: IncomingPaymentEvent): IncomingPaymentEvent;
}

/** All an outcome may carry: no card data (plan 13). */
const OUTCOME_KEYS = ["status", "providerPaymentId", "failureCode", "checkoutUrl"];

let counter = 0;
const purchase = (overrides: Partial<Purchase> = {}): Purchase => ({
  paymentId: `test-payment-${++counter}`,
  amount: 4_900,
  currency: "EGP",
  description: "Orvistra: Test starter, 1 month",
  returnUrl: "https://app.example.test/accounts/test-account/billing/payments/test-payment",
  checkoutMinutes: 1380,
  ...overrides,
});

/**
 * Where a checkout ends. A provider that answers at once (the simulator) says it in the checkout's
 * answer; one with a hosted page answers `pending` and says it once the page settles.
 */
async function finished(contract: PaymentContractSetup, outcome: PaymentOutcome, result: "succeeded" | "failed"): Promise<PaymentOutcome> {
  if (outcome.status !== "pending") return outcome;
  contract.settle(outcome.providerPaymentId, result);
  return contract.provider.getPayment(outcome.providerPaymentId);
}

/** One suite every payment adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describePaymentProviderContract(name: string, setup: (log: ProviderLog) => PaymentContractSetup) {
  describe(`${name}: payment provider contract`, () => {
    it("answers a checkout with the provider's ids alone, nothing about the card", async () => {
      const contract = setup(recordingLog());
      const outcomes = [await contract.provider.createCheckout(purchase())];
      contract.nextPayment("fail");
      outcomes.push(await contract.provider.createCheckout(purchase()));
      contract.nextPayment("pending");
      const pending = await contract.provider.createCheckout(purchase());
      outcomes.push(pending);
      contract.settle(pending.providerPaymentId, "succeeded");
      outcomes.push(await contract.provider.getPayment(pending.providerPaymentId));
      for (const outcome of outcomes) {
        expect(outcome.providerPaymentId).toEqual(expect.any(String));
        for (const key of Object.keys(outcome)) expect(OUTCOME_KEYS).toContain(key);
      }
    });

    it("answers the same purchase once, however often it is sent", async () => {
      const { provider } = setup(recordingLog());
      const one = purchase();
      const first = await provider.createCheckout(one);
      const again = await provider.createCheckout(one);
      expect(again.providerPaymentId).toBe(first.providerPaymentId);
    });

    it("reports a declined card as a failed payment, and the provider being down as ProviderUnavailable", async () => {
      const contract = setup(recordingLog());
      contract.nextPayment("fail");
      expect(await finished(contract, await contract.provider.createCheckout(purchase()), "failed")).toMatchObject({ status: "failed", failureCode: expect.any(String) });
      contract.nextPayment("unavailable");
      const error = await contract.provider.createCheckout(purchase()).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderUnavailable);
      expect(error).toMatchObject({ provider: contract.provider.name, operation: PaymentOperation.checkout });
    });

    it("follows a pending payment to its end, by asking and by signed event", async () => {
      const contract = setup(recordingLog());
      contract.nextPayment("pending");
      const pending = await contract.provider.createCheckout(purchase());
      expect(pending.status).toBe("pending");
      expect(await contract.provider.getPayment(pending.providerPaymentId)).toMatchObject({ status: "pending" });

      contract.settle(pending.providerPaymentId, "succeeded");
      expect(await contract.provider.getPayment(pending.providerPaymentId)).toMatchObject({ status: "succeeded" });
      const event = contract.provider.parseEvent(contract.paymentEvent(pending.providerPaymentId, "test-event-1"));
      expect(event).toMatchObject({ kind: "payment", eventId: "test-event-1", outcome: { status: "succeeded", providerPaymentId: pending.providerPaymentId } });
    });

    it("closes a pending page so nothing is paid on it, and keeps a payment made before", async () => {
      const contract = setup(recordingLog());
      const { provider } = contract;
      contract.nextPayment("pending");
      const open = await provider.createCheckout(purchase());
      expect(await provider.closeCheckout(open.providerPaymentId)).toMatchObject({ status: "failed", failureCode: CHECKOUT_CANCELED });
      expect(await provider.getPayment(open.providerPaymentId)).toMatchObject({ status: "failed" });
      // Closing again answers the same.
      expect(await provider.closeCheckout(open.providerPaymentId)).toMatchObject({ status: "failed" });

      contract.nextPayment("pending");
      const paid = await provider.createCheckout(purchase());
      contract.settle(paid.providerPaymentId, "succeeded");
      expect(await provider.closeCheckout(paid.providerPaymentId)).toMatchObject({ status: "succeeded", providerPaymentId: paid.providerPaymentId });
    });

    it("refuses an event whose signature does not match", () => {
      const contract = setup(recordingLog());
      const event = contract.tampered(contract.paymentEvent("test-unknown", "test-event-2"));
      expect(() => contract.provider.parseEvent(event)).toThrow(ProviderRejected);
      expect(() => contract.provider.parseEvent({ rawBody: Buffer.from("{}"), headers: {} })).toThrow(expect.objectContaining({ errorCode: PaymentErrorCode.eventRefused }));
    });

    it("refunds part of a payment, never more than was paid", async () => {
      const contract = setup(recordingLog());
      const { provider } = contract;
      const paid = await finished(contract, await provider.createCheckout(purchase({ amount: 1_000 })), "succeeded");
      expect(paid.status).toBe("succeeded");
      await expect(provider.refund(paid.providerPaymentId, 600, "test-refund-1")).resolves.toMatchObject({ providerRefundId: expect.any(String) });
      await expect(provider.refund(paid.providerPaymentId, 600, "test-refund-2")).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("logs the provider and the operation, never what was bought", async () => {
      const log = recordingLog();
      const { provider } = setup(log);
      const bought = purchase();
      await provider.createCheckout(bought);
      expect(log.lines[0]?.fields).toMatchObject({ provider: provider.name, operation: PaymentOperation.checkout, event: ProviderEvent.callSucceeded });
      expect(log.text()).not.toContain(bought.description);
    });
  });
}
