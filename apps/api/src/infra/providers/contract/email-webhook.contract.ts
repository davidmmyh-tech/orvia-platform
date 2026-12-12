import { ProviderRejected } from "../provider-error";
import { EmailErrorCode, type EmailProvider, type IncomingWebhook } from "../email/email-provider.port";
import { signWebhook, WEBHOOK_TOLERANCE_MS } from "../email/adapters/webhook-signature";

/** A fake signing secret, shaped like Resend's. */
export const TEST_WEBHOOK_SECRET = `whsec_${Buffer.from("test-webhook-secret-not-real-0001").toString("base64")}`;

/** The moment every contract test runs at. */
export const WEBHOOK_TEST_NOW = Date.parse("2026-01-05T09:00:00.000Z");

/** What a provider sends, in its own words; the contract asks each adapter to write its own body. */
export type WebhookCase =
  | { type: "permanent_bounce" | "temporary_bounce" | "complaint"; recipient: string }
  | { type: "suppression_removed"; recipient: string }
  | { type: "other" };

export interface EmailWebhookContractSetup {
  /** The adapter, with TEST_WEBHOOK_SECRET as its secret and WEBHOOK_TEST_NOW as its clock. */
  provider: EmailProvider;
  /** The provider's own JSON body for one case. */
  body(event: WebhookCase): string;
}

/** Every email adapter reads webhooks the same way (admin-views-bounces-and-recovery.md, Email bounces). */
export function describeEmailWebhookContract(name: string, setup: () => EmailWebhookContractSetup): void {
  describe(`${name}: email webhook contract`, () => {
    const signed = (body: string, id = "evt_test_1", at = WEBHOOK_TEST_NOW, secret = TEST_WEBHOOK_SECRET): IncomingWebhook => signWebhook(body, secret, id, at);

    it("reads a permanent bounce, with the event id and recipients", () => {
      const { provider, body } = setup();
      const event = provider.readWebhook(signed(body({ type: "permanent_bounce", recipient: "test-user-1@example.test" })));
      expect(event).toEqual({ kind: "bounced", eventId: "evt_test_1", recipients: ["test-user-1@example.test"] });
    });

    it("ignores a temporary bounce and unknown events", () => {
      const { provider, body } = setup();
      expect(provider.readWebhook(signed(body({ type: "temporary_bounce", recipient: "test-user-1@example.test" }))).kind).toBe("ignored");
      expect(provider.readWebhook(signed(body({ type: "other" }))).kind).toBe("ignored");
    });

    it("reads a complaint and an address taken off the provider's list", () => {
      const { provider, body } = setup();
      expect(provider.readWebhook(signed(body({ type: "complaint", recipient: "test-user-1@example.test" })))).toMatchObject({ kind: "complained", recipients: ["test-user-1@example.test"] });
      expect(provider.readWebhook(signed(body({ type: "suppression_removed", recipient: "test-user-1@example.test" })))).toMatchObject({ kind: "unsuppressed", recipients: ["test-user-1@example.test"] });
    });

    it("refuses a wrong secret, a changed body, missing headers and an old or future timestamp", () => {
      const { provider, body } = setup();
      const raw = body({ type: "complaint", recipient: "test-user-1@example.test" });
      const good = signed(raw);
      const cases: IncomingWebhook[] = [
        signed(raw, "evt_test_1", WEBHOOK_TEST_NOW, `whsec_${Buffer.from("another-secret-not-real-0002").toString("base64")}`),
        { ...good, rawBody: Buffer.from(raw.replace("test-user-1", "test-user-2")) },
        { ...good, headers: { ...good.headers, "svix-signature": undefined } },
        { ...good, headers: { ...good.headers, "svix-id": "evt_other" } },
        signed(raw, "evt_test_1", WEBHOOK_TEST_NOW - WEBHOOK_TOLERANCE_MS - 1_000),
        signed(raw, "evt_test_1", WEBHOOK_TEST_NOW + WEBHOOK_TOLERANCE_MS + 1_000),
      ];
      for (const request of cases) {
        const error = (() => {
          try {
            provider.readWebhook(request);
          } catch (caught) {
            return caught;
          }
        })();
        expect(error).toBeInstanceOf(ProviderRejected);
        expect(error).toMatchObject({ errorCode: EmailErrorCode.webhookRefused });
      }
    });

    it("accepts any of several signatures (secret rotation)", () => {
      const { provider, body } = setup();
      const request = signed(body({ type: "complaint", recipient: "test-user-1@example.test" }));
      request.headers["svix-signature"] = `v1,${Buffer.alloc(32).toString("base64")} ${request.headers["svix-signature"]}`;
      expect(provider.readWebhook(request).kind).toBe("complained");
    });
  });
}
