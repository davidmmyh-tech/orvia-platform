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
      event.type === "published" || event.type === "failed" ? { type: "post", postRef: event.post.ref } : event.type === "account_disconnected" || event.type === "numbers_changed" ? { type: event.type, accountRef: event.accountRef } : { type: "other" };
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
    const sent = await worker.publish({ accountRef: accountRef!, channel: "instagram", text: "Test caption", picture: { bytes: Buffer.from("x"), mimeType: "image/png", generated: true }, video: null, idempotencyKey: "test-post-1:1", reference: "test-post-1" });
    expect(await api.post(sent.ref)).toEqual(sent);
    expect(worker.published).toHaveLength(1);
    expect(api.published).toHaveLength(0);
  });

  it("answers the same posts and days to every copy, with numbers that grow as a post ages and never go down", async () => {
    const at = Date.parse("2026-03-10T12:00:00.000Z");
    const read = async (now: number) => {
      const provider = new SimulatedSocialProvider({ log: recordingLog(), now: () => now });
      const accountRef = "sim_acc_instagram_test-1_only";
      return { posts: (await provider.posts({ accountRef, from: "2026-02-08", to: "2026-03-10", cursor: null })).posts, days: await provider.accountDays({ accountRef, from: "2026-03-01", to: "2026-03-12" }) };
    };
    const first = await read(at);
    expect(await read(at)).toEqual(first);
    // Nothing of a day that has not come; today is there, still growing.
    expect(first.days.map((found) => found.day).at(-1)).toBe("2026-03-10");
    const later = await read(at + 6 * 3_600_000);
    expect(later.days.at(-1)!.metrics.reach!).toBeGreaterThan(first.days.at(-1)!.metrics.reach!);
    expect(later.days[0]).toEqual(first.days[0]);
    for (const post of first.posts) expect(later.posts.find((found) => found.ref === post.ref)!.metrics.likes!).toBeGreaterThanOrEqual(post.metrics.likes!);
    // Instagram gives no link clicks: null, never 0.
    expect(first.posts.every((post) => post.metrics.clicks === null && post.metrics.reach !== null)).toBe(true);
  });

  it("answers no picture for one the channel no longer serves, and refuses a ref that is not its own", async () => {
    const provider = new SimulatedSocialProvider({ log: recordingLog() });
    expect(await provider.picture("sim_pic_gone")).toBeNull();
    expect(await provider.picture("https://media.example.test/a.png").catch((caught: unknown) => caught)).toBeInstanceOf(ProviderRejected);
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
