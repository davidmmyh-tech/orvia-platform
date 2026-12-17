import { ProviderRejected } from "../../provider-error";
import { signStandardWebhook, SOCIAL_WEBHOOK_TOLERANCE_MS } from "../adapters/standard-webhook";
import { SocialErrorCode, type SocialPost, type SocialProvider, type SocialWebhookRequest } from "../social.port";

/** A fake signing secret, in the Standard Webhooks shape. */
export const TEST_SOCIAL_WEBHOOK_SECRET = `whsec_${Buffer.from("test-social-webhook-secret-0001").toString("base64")}`;

/** The moment every contract test runs at. */
export const SOCIAL_WEBHOOK_TEST_NOW = Date.parse("2026-01-05T09:00:00.000Z");

/** What a provider sends, in our words; the contract asks each adapter to write its own body. */
export type SocialWebhookCase = { type: "published" | "failed"; post: SocialPost } | { type: "account_disconnected"; accountRef: string } | { type: "numbers_changed"; accountRef: string } | { type: "other" };

export interface SocialWebhookContractSetup {
  /** The adapter, with TEST_SOCIAL_WEBHOOK_SECRET as its secret and SOCIAL_WEBHOOK_TEST_NOW as its clock. */
  provider: SocialProvider;
  /** The provider's own JSON body for one case. */
  body(event: SocialWebhookCase): string;
  /** A post of this provider that was published, and one the channel refused, as `post()` would answer them. */
  posts: { published: SocialPost; failed: SocialPost };
}

/** Every social adapter reads webhooks the same way (social-publishing.md, Failure handling). */
export function describeSocialWebhookContract(name: string, setup: () => SocialWebhookContractSetup): void {
  describe(`${name}: social webhook contract`, () => {
    const signed = (body: string, id = "evt_test_1", at = SOCIAL_WEBHOOK_TEST_NOW, secret = TEST_SOCIAL_WEBHOOK_SECRET): SocialWebhookRequest => signStandardWebhook(body, secret, id, at);

    it("reads a published and a failed post, with the event id", () => {
      const { provider, body, posts } = setup();
      expect(provider.readWebhook(signed(body({ type: "published", post: posts.published })))).toEqual({ kind: "post", eventId: "evt_test_1", postRef: posts.published.ref, post: posts.published });
      expect(provider.readWebhook(signed(body({ type: "failed", post: posts.failed }), "evt_test_2"))).toEqual({ kind: "post", eventId: "evt_test_2", postRef: posts.failed.ref, post: posts.failed });
    });

    it("reads an account that lost its connection, and ignores what it does not know", () => {
      const { provider, body } = setup();
      expect(provider.readWebhook(signed(body({ type: "account_disconnected", accountRef: "test-account-ref" })))).toEqual({ kind: "account_disconnected", eventId: "evt_test_1", accountRef: "test-account-ref" });
      expect(provider.readWebhook(signed(body({ type: "other" })))).toEqual({ kind: "ignored", eventId: "evt_test_1" });
    });

    it("reads an account whose numbers were read again", () => {
      const { provider, body } = setup();
      expect(provider.readWebhook(signed(body({ type: "numbers_changed", accountRef: "test-account-ref" })))).toEqual({ kind: "numbers_changed", eventId: "evt_test_1", accountRef: "test-account-ref" });
    });

    it("refuses a wrong secret, a changed body, missing headers and an old or future timestamp", () => {
      const { provider, body } = setup();
      const raw = body({ type: "account_disconnected", accountRef: "test-account-ref" });
      const good = signed(raw);
      const cases: SocialWebhookRequest[] = [
        signed(raw, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW, `whsec_${Buffer.from("another-secret-not-real-0002").toString("base64")}`),
        { ...good, rawBody: Buffer.from(raw.replace("test-account-ref", "other-account-ref")) },
        { ...good, headers: { ...good.headers, "webhook-signature": undefined } },
        { ...good, headers: { ...good.headers, "webhook-id": "evt_other" } },
        signed(raw, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW - SOCIAL_WEBHOOK_TOLERANCE_MS - 1_000),
        signed(raw, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW + SOCIAL_WEBHOOK_TOLERANCE_MS + 1_000),
        signed("not json"),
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
        expect(error).toMatchObject({ errorCode: SocialErrorCode.webhookRefused });
      }
    });

    it("accepts any of several signatures (secret rotation)", () => {
      const { provider, body } = setup();
      const request = signed(body({ type: "other" }));
      request.headers["webhook-signature"] = `v1,${Buffer.alloc(32).toString("base64")} ${request.headers["webhook-signature"]}`;
      expect(provider.readWebhook(request).kind).toBe("ignored");
    });
  });
}
