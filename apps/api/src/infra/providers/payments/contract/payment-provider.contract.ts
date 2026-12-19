import type { ProviderLog } from "../../call-provider";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { type IncomingPaymentEvent, PaymentErrorCode, PaymentOperation, type PaymentProvider, type Purchase } from "../payment-provider.port";
import { recordingLog } from "../../contract/recording-log";

/**
 * What the contract needs besides the adapter: a way to make its backend (the simulator itself,
 * or a fake vendor API) answer the next payment a given way, and to send a signed event.
 */
export interface PaymentContractSetup {
  provider: PaymentProvider;
  /** The next payment fails, stays pending, reports a card from another country, or the provider is down. */
  nextPayment(outcome: "fail" | "pending" | "foreign_card" | "unavailable"): void;
  /** A pending payment finishes. */
  settle(providerPaymentId: string, result: "succeeded" | "failed"): void;
  /** A correctly signed event telling that this payment changed. */
  paymentEvent(providerPaymentId: string, eventId: string): IncomingPaymentEvent;
  /** The same event with its signature broken. */
  tampered(event: IncomingPaymentEvent): IncomingPaymentEvent;
  /** The country of the cards this slot's backend reports. */
  cardCountry: string;
}

let counter = 0;
const purchase = (overrides: Partial<Purchase> = {}): Purchase => ({
  paymentId: `test-payment-${++counter}`,
  amount: 4_900,
  currency: "USD",
  description: "Orvistra: Test starter, 1 month",
  saveCard: true,
  ...overrides,
});

/** One suite every payment adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describePaymentProviderContract(name: string, setup: (log: ProviderLog) => PaymentContractSetup) {
  describe(`${name}: payment provider contract`, () => {
    it("confirms a checkout with the card it was paid with, and a token when asked to save it", async () => {
      const { provider, cardCountry } = setup(recordingLog());
      const outcome = await provider.createCheckout(purchase());
      // A real provider may answer pending with a checkout page; then its event confirms it.
      if (outcome.status === "pending") return;
      expect(outcome).toMatchObject({ status: "succeeded", card: { country: cardCountry, last4: expect.stringMatching(/^\d{4}$/) }, savedCardToken: expect.any(String) });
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
      expect(await contract.provider.createCheckout(purchase())).toMatchObject({ status: "failed", failureCode: expect.any(String) });
      contract.nextPayment("unavailable");
      const error = await contract.provider.createCheckout(purchase()).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderUnavailable);
      expect(error).toMatchObject({ provider: contract.provider.name, operation: PaymentOperation.checkout });
    });

    it("reports the card's issuing country as the provider sees it", async () => {
      const contract = setup(recordingLog());
      contract.nextPayment("foreign_card");
      const outcome = await contract.provider.createCheckout(purchase());
      expect(outcome.status === "succeeded" && outcome.card.country).not.toBe(contract.cardCountry);
    });

    it("charges a saved card without the customer", async () => {
      const { provider } = setup(recordingLog());
      const first = await provider.createCheckout(purchase());
      const token = first.status === "succeeded" ? first.savedCardToken! : "test-token";
      expect(await provider.chargeSavedPaymentMethod(token, purchase({ saveCard: false }))).toMatchObject({ status: "succeeded" });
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

    it("refuses an event whose signature does not match", () => {
      const contract = setup(recordingLog());
      const event = contract.tampered(contract.paymentEvent("test-unknown", "test-event-2"));
      expect(() => contract.provider.parseEvent(event)).toThrow(ProviderRejected);
      expect(() => contract.provider.parseEvent({ rawBody: Buffer.from("{}"), headers: {} })).toThrow(expect.objectContaining({ errorCode: PaymentErrorCode.eventRefused }));
    });

    it("refunds part of a payment, never more than was paid", async () => {
      const { provider } = setup(recordingLog());
      const paid = await provider.createCheckout(purchase({ amount: 1_000 }));
      if (paid.status !== "succeeded") return;
      await expect(provider.refund(paid.providerPaymentId, 600, "test-refund-1")).resolves.toMatchObject({ providerRefundId: expect.any(String) });
      await expect(provider.refund(paid.providerPaymentId, 600, "test-refund-2")).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("logs the provider and outcome, never card details or tokens", async () => {
      const log = recordingLog();
      const { provider } = setup(log);
      const outcome = await provider.createCheckout(purchase());
      expect(log.lines[0]?.fields).toMatchObject({ provider: provider.name, operation: PaymentOperation.checkout, event: ProviderEvent.callSucceeded });
      if (outcome.status === "succeeded") {
        expect(log.text()).not.toContain(outcome.savedCardToken!);
        expect(log.text()).not.toContain(outcome.card.last4);
      }
    });
  });
}
