import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { describeSocialProviderContract } from "../contract/social.contract";
import { describeSocialWebhookContract, SOCIAL_WEBHOOK_TEST_NOW, TEST_SOCIAL_WEBHOOK_SECRET } from "../contract/social-webhook.contract";
import { SimulatedSocialProvider, type SimulatedSocialWebhookBody } from "./simulated-social.adapter";

describeSocialProviderContract("simulated", (log) => new SimulatedSocialProvider({ log }));

const withSecret = () => new SimulatedSocialProvider({ log: recordingLog(), webhookSecret: TEST_SOCIAL_WEBHOOK_SECRET, now: () => SOCIAL_WEBHOOK_TEST_NOW });

describeSocialWebhookContract("simulated", () => ({
  provider: withSecret(),
  body: (event) => {
    const body: SimulatedSocialWebhookBody =
      event.type === "published" || event.type === "failed" ? { type: "post", postRef: event.post.ref } : event.type === "account_disconnected" ? { type: "account_disconnected", accountRef: event.accountRef } : { type: "other" };
    return JSON.stringify(body);
  },
  posts: {
    published: { ref: `sim_post_ok_instagram_0123456789abcdef_${Buffer.from("test-post-1").toString("hex")}`, state: "published", url: "https://social.example.test/instagram/0123456789abcdef", failure: null, reference: "test-post-1" },
    failed: { ref: `sim_post_refused_instagram_0123456789abcdef_${Buffer.from("test-post-2").toString("hex")}`, state: "failed", url: null, failure: "content_refused", reference: "test-post-2" },
  },
}));

describe("SimulatedSocialProvider", () => {
  it("keeps no state: another copy reads what the first one connected and posted", async () => {
    const api = new SimulatedSocialProvider({ log: recordingLog() });
    const worker = new SimulatedSocialProvider({ log: recordingLog() });
    const started = await api.connect({ groupRef: (await api.group("test-workspace-1")).groupRef, channel: "instagram", returnUrl: "https://app.example.test/back" });
    const { accountRef } = await worker.connection(started.ref);
    const sent = await worker.publish({ accountRef: accountRef!, channel: "instagram", text: "Test caption", picture: { bytes: Buffer.from("x"), mimeType: "image/png" }, idempotencyKey: "test-post-1:1", reference: "test-post-1" });
    expect(await api.post(sent.ref)).toEqual(sent);
    expect(worker.published).toHaveLength(1);
    expect(api.published).toHaveLength(0);
  });

  it("sends the person straight back to us, with the connection named", async () => {
    const provider = new SimulatedSocialProvider({ log: recordingLog(), nextId: () => "test_id" });
    const started = await provider.connect({ groupRef: "sim_grp_test", channel: "facebook", returnUrl: "https://app.example.test/back?from=channels" });
    expect(started.ref).toBe("sim_con_facebook_test-id");
    expect(started.signInUrl).toBe("https://app.example.test/back?from=channels&connectionId=sim_con_facebook_test-id");
  });

  it("signs its own webhooks so the API can read them, and refuses every webhook without a secret", () => {
    const provider = withSecret();
    const request = provider.webhook({ type: "account_disconnected", accountRef: "sim_acc_instagram_x_only" }, "sim_evt_1");
    expect(provider.readWebhook(request)).toEqual({ kind: "account_disconnected", eventId: "sim_evt_1", accountRef: "sim_acc_instagram_x_only" });
    expect(() => new SimulatedSocialProvider({ log: recordingLog(), now: () => SOCIAL_WEBHOOK_TEST_NOW }).readWebhook(request)).toThrow(ProviderRejected);
  });
});
