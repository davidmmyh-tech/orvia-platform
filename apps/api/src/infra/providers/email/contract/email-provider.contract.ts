import type { ProviderLog } from "../../call-provider";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { EmailOperation, type EmailProvider, type OutgoingEmail } from "../email-provider.port";
import { recordingLog } from "../../contract/recording-log";

/**
 * Builds the adapter under test. Its backend (the simulator itself, or a fake vendor API) must
 * refuse recipients named `+reject` and stay down for `+unavailable`, like the simulator.
 */
export type EmailContractSetup = (log: ProviderLog) => EmailProvider;

const email = (overrides: Partial<OutgoingEmail> = {}): OutgoingEmail => ({
  to: "test-user-1@example.test",
  subject: "Test subject",
  html: "<p>Test body https://app.example.test/verify?token=test-token-1</p>",
  text: "Test body https://app.example.test/verify?token=test-token-1",
  idempotencyKey: "test-email-1",
  template: "test_template",
  ...overrides,
});

/** One suite every email adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeEmailProviderContract(name: string, setup: EmailContractSetup): void {
  describe(`${name}: email provider contract`, () => {
    it("sends and returns the provider's message id", async () => {
      const provider = setup(recordingLog());
      const sent = await provider.send(email());
      expect(sent.providerMessageId).toEqual(expect.any(String));
      expect(sent.providerMessageId).not.toBe("");
    });

    it("sends an email for a store, under its name", async () => {
      const provider = setup(recordingLog());
      const sent = await provider.send(email({ idempotencyKey: "test-store-1", sender: { name: "Test Store 1", replyTo: "test-owner-1@example.test" } }));
      expect(sent.providerMessageId).toEqual(expect.any(String));
    });

    it("sends once per idempotency key", async () => {
      const provider = setup(recordingLog());
      const first = await provider.send(email({ idempotencyKey: "test-once" }));
      const again = await provider.send(email({ idempotencyKey: "test-once" }));
      const other = await provider.send(email({ idempotencyKey: "test-other" }));
      expect(again.providerMessageId).toBe(first.providerMessageId);
      expect(other.providerMessageId).not.toBe(first.providerMessageId);
    });

    it("reports a refused recipient as ProviderRejected", async () => {
      const provider = setup(recordingLog());
      const error = await provider.send(email({ to: "test-user+reject@example.test" })).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderRejected);
      expect(error).toMatchObject({ provider: provider.name, operation: EmailOperation.send });
    });

    it("reports a provider that stays down as ProviderUnavailable", async () => {
      const provider = setup(recordingLog());
      const error = await provider.send(email({ to: "test-user+unavailable@example.test" })).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderUnavailable);
      expect(error).toMatchObject({ provider: provider.name, operation: EmailOperation.send });
    });

    it("logs the provider and outcome, never the recipient, content or link", async () => {
      const log = recordingLog();
      const provider = setup(log);
      await provider.send(email());
      await provider.send(email({ to: "test-user+reject@example.test", idempotencyKey: "test-email-2" })).catch(() => undefined);

      expect(log.lines.map((line) => line.fields.event)).toEqual([ProviderEvent.callSucceeded, ProviderEvent.callRejected]);
      expect(log.lines[0]?.fields).toMatchObject({ provider: provider.name, operation: EmailOperation.send, attempt: 1 });
      for (const secret of ["example.test", "test-token-1", "Test subject", "Test body"]) {
        expect(log.text()).not.toContain(secret);
      }
    });
  });
}
