import sharp from "sharp";
import type { SimulatedSocialProvider, SimulatedSocialWebhookBody } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { SOCIAL_PROVIDER, type SocialChannel } from "@/infra/providers/social/social.port";
import { Files } from "@/modules/core/files/files.module";
import { PostPublisher } from "@/modules/core/social/social.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const MINUTE = 60_000;

/** docs/features/social-publishing.md */
describe("Social publishing (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["agents", "social_publishing"]) await t.setFlag(flag, true);
    simulator().published.length = 0;
  });

  afterAll(() => t.app.close());

  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const publisher = () => t.app.get(PostPublisher, { strict: false });
  const postWebhook = (body: SimulatedSocialWebhookBody, id?: string) => {
    const request = simulator().webhook(body, id);
    return t
      .http()
      .post("/v1/webhooks/social")
      .set({ ...(request.headers as Record<string, string>) })
      .send(request.rawBody.toString());
  };

  /** An account with a workspace and a campaign to hold posts. */
  async function setUp(email = "owner-1@example.test") {
    const a = await fx.account(email);
    const workspaceId = a.workspaces[0]!.id;
    const now = t.clock.now();
    const campaign = await t.prisma.campaign.create({ data: { workspaceId, goal: "Sell the winter gift sets", title: "Sell the winter gift sets", createdAt: now, updatedAt: now } });
    return { ...a, workspaceId, campaignId: campaign.id, social: `/v1/workspaces/${workspaceId}/social/accounts`, posts: `/v1/workspaces/${workspaceId}/posts` };
  }
  type SetUp = Awaited<ReturnType<typeof setUp>>;

  /** Connects the channel's account through the simulated sign-in. */
  async function connect(a: SetUp, channel: SocialChannel, optionId?: string) {
    await a.browser.post(`${a.social}/${channel}/connect`).expect(200);
    const connection = (await a.browser.get(`${a.social}/${channel}/connection`).expect(200)).body.data;
    if (optionId) return (await a.browser.post(`${a.social}/${channel}/connection/choose`, { optionId }).expect(200)).body.data;
    return connection;
  }

  let position = 0;
  /** A post due `minutes` from now (negative: already due). */
  async function post(a: SetUp, input: { channel?: SocialChannel | null; caption?: string; minutes?: number; fileId?: string } = {}) {
    const now = t.clock.now();
    const row = await t.prisma.post.create({
      data: { workspaceId: a.workspaceId, campaignId: a.campaignId, position: position++, channel: input.channel === undefined ? "facebook" : input.channel, caption: input.caption ?? "Gift sets are back", callToAction: "Shop now", hashtags: ["gifts", "winter"], fileId: input.fileId ?? null, scheduledAt: new Date(now.getTime() + (input.minutes ?? -1) * MINUTE), createdAt: now, updatedAt: now },
    });
    return row.id;
  }
  const stored = (id: string) => t.prisma.post.findUniqueOrThrow({ where: { id } });
  const calendar = async (a: SetUp) => {
    const now = t.clock.now().getTime();
    const from = new Date(now - 20 * 24 * 60 * MINUTE).toISOString();
    const to = new Date(now + 20 * 24 * 60 * MINUTE).toISOString();
    const posts = (await a.browser.get(`${a.posts}?from=${from}&to=${to}`).expect(200)).body.data.posts as Array<{ id: string; publish: { state: string; reason: string | null; url: string | null; publishedAt: string | null } }>;
    return new Map(posts.map((each) => [each.id, each.publish]));
  };
  async function picture(a: SetUp, width: number, height: number) {
    const bytes = await sharp({ create: { width, height, channels: 3, background: "#3355ff" } }).png().toBuffer();
    return (await t.app.get(Files, { strict: false }).storeMade({ workspaceId: a.workspaceId, userId: a.owner.id, bytes, type: "image/png" })).id;
  }
  const audits = async (action: string) => t.prisma.auditEvent.findMany({ where: { action } });

  describe("accounts", () => {
    it("the owner connects a channel through its sign-in; the account is kept, shown to members and audited", async () => {
      const a = await setUp();
      expect((await a.browser.get(a.social).expect(200)).body.data).toEqual({ open: true, accounts: [] });

      const { signInUrl } = (await a.browser.post(`${a.social}/instagram/connect`).expect(200)).body.data;
      expect(signInUrl).toContain(`/w/${a.workspaceId}/channels?connecting=instagram`);
      const connection = (await a.browser.get(`${a.social}/instagram/connection`).expect(200)).body.data;
      expect(connection).toMatchObject({ state: "connected", options: [], account: { channel: "instagram", state: "connected", handle: "simulated_instagram", tiktok: null } });
      // The connection ended: asking again finds nothing waiting, and adds no second account.
      expect((await a.browser.get(`${a.social}/instagram/connection`).expect(200)).body.data.state).toBe("none");
      expect(await t.prisma.socialAccount.count()).toBe(1);

      const member = await fx.member(a.accountId, [a.workspaceId]);
      expect((await member.browser.get(a.social).expect(200)).body.data.accounts).toHaveLength(1);
      expect((await member.browser.post(`${a.social}/facebook/connect`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.delete(`${a.social}/instagram`).expect(403)).body.errorCode).toBe("forbidden");

      const [event] = await audits("social_account.connected");
      expect(event).toMatchObject({ actorType: "user", actorId: a.owner.id, targetType: "social_account", after: { workspaceId: a.workspaceId, channel: "instagram", provider: "simulated", replaced: false } });
      // Never the handle or the name.
      expect(JSON.stringify(event)).not.toContain("simulated_instagram");
    });

    it("a sign-in that reaches several places waits for a choice; another account's people see nothing of it", async () => {
      const a = await setUp();
      await a.browser.post(`${a.social}/facebook/connect`).expect(200);
      const waiting = (await a.browser.get(`${a.social}/facebook/connection`).expect(200)).body.data;
      expect(waiting.state).toBe("awaiting_choice");
      expect(waiting.options.map((option: { id: string; kind: string }) => [option.id, option.kind])).toEqual([["page-1", "page"], ["page-2", "page"]]);
      expect(await t.prisma.socialAccount.count()).toBe(0);

      const chosen = (await a.browser.post(`${a.social}/facebook/connection/choose`, { optionId: "page-2" }).expect(200)).body.data;
      expect(chosen).toMatchObject({ state: "connected", account: { channel: "facebook", name: "Simulated Page Two" } });
      expect((await a.browser.post(`${a.social}/facebook/connection/choose`, { optionId: "page-1" }).expect(409)).body.errorCode).toBe("social_no_connection");

      const other = await setUp("owner-2@example.test");
      expect((await other.browser.get(other.social).expect(200)).body.data.accounts).toEqual([]);
      await other.browser.get(a.social).expect(404);
      await a.browser.post(`${a.social}/threads/connect`).expect(404);
    });

    it("disconnecting removes the account and is audited; it works while publishing is off, when connecting is closed", async () => {
      const a = await setUp();
      await connect(a, "linkedin", "company");
      await t.setFlag("social_publishing", false);

      expect((await a.browser.get(a.social).expect(200)).body.data).toMatchObject({ open: false, accounts: [{ channel: "linkedin" }] });
      expect((await a.browser.post(`${a.social}/instagram/connect`).expect(403)).body.errorCode).toBe("social_closed");
      expect((await a.browser.get(`${a.social}/linkedin/connection`).expect(403)).body.errorCode).toBe("social_closed");

      await a.browser.delete(`${a.social}/linkedin`).expect(204);
      expect(await t.prisma.socialAccount.count()).toBe(0);
      await a.browser.delete(`${a.social}/linkedin`).expect(404);
      expect(await audits("social_account.disconnected")).toHaveLength(1);
    });

    it("TikTok: the person chooses who may see posts, from what the account allows, and agrees; nothing goes out before", async () => {
      const a = await setUp();
      await connect(a, "tiktok");
      const fileId = await picture(a, 576, 1024);
      const id = await post(a, { channel: "tiktok", fileId, minutes: 30 });
      expect((await calendar(a)).get(id)).toMatchObject({ state: "scheduled", reason: "choices_needed" });

      const { audiences } = (await a.browser.get(`${a.social}/tiktok/options`).expect(200)).body.data;
      expect(audiences).toContain("SELF_ONLY");
      await a.browser.put(`${a.social}/tiktok/choices`, { audience: "EVERYONE_ON_EARTH", allowComments: true, agreed: true }).expect(400);
      await a.browser.put(`${a.social}/tiktok/choices`, { audience: "SELF_ONLY", allowComments: true, agreed: false }).expect(400);
      const saved = (await a.browser.put(`${a.social}/tiktok/choices`, { audience: "SELF_ONLY", allowComments: false, agreed: true }).expect(200)).body.data;
      expect(saved.tiktok).toEqual({ audience: "SELF_ONLY", allowComments: false });
      expect((await calendar(a)).get(id)).toMatchObject({ state: "scheduled", reason: null });

      t.clock.advance(31 * MINUTE);
      await publisher().sweep();
      expect((await stored(id)).publishState).toBe("published");
      expect(simulator().published[0]).toMatchObject({ channel: "tiktok", tiktok: { audience: "SELF_ONLY", allowComments: false } });
      expect(simulator().published[0]!.picture?.mimeType).toBe("image/png");
    });
  });

  describe("publishing", () => {
    it("a due post goes out once, with its text in order; it shows as published with its link and can no longer be changed", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      const due = await post(a);
      const later = await post(a, { minutes: 90 });

      expect(await publisher().sweep()).toEqual({ missed: 0, sent: 1, checked: 0 });
      expect(await publisher().sweep()).toEqual({ missed: 0, sent: 0, checked: 0 });
      expect(simulator().published).toHaveLength(1);
      expect(simulator().published[0]).toMatchObject({ channel: "facebook", text: "Gift sets are back\n\nShop now\n\n#gifts #winter", picture: null, reference: due, idempotencyKey: `${due}:0` });

      const shown = await calendar(a);
      expect(shown.get(due)).toMatchObject({ state: "published", reason: null });
      expect(shown.get(due)!.url).toContain("https://social.example.test/facebook/");
      expect(shown.get(due)!.publishedAt).not.toBeNull();
      expect(shown.get(later)).toMatchObject({ state: "scheduled", reason: null });

      const change = { channel: "facebook", caption: "Changed", callToAction: null, hashtags: [], scheduledAt: new Date(t.clock.now().getTime() + 60 * MINUTE).toISOString() };
      expect((await a.browser.put(`${a.posts}/${due}`, change).expect(409)).body.errorCode).toBe("post_published");
      expect((await a.browser.post(`${a.posts}/${due}/publish`).expect(409)).body.errorCode).toBe("post_not_sendable");
    });

    it("the calendar says beforehand what stands in a post's way; nothing is said while publishing is off", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      await connect(a, "linkedin", "member");
      const tall = await picture(a, 576, 1024);
      const square = await picture(a, 1024, 1024);
      const ids = {
        noChannel: await post(a, { channel: null, minutes: 60 }),
        noAccount: await post(a, { channel: "facebook", minutes: 60 }),
        noPicture: await post(a, { channel: "instagram", minutes: 60 }),
        tall: await post(a, { channel: "instagram", minutes: 60, fileId: tall }),
        square: await post(a, { channel: "instagram", minutes: 60, fileId: square }),
        long: await post(a, { channel: "linkedin", minutes: 60, caption: "x".repeat(3001) }),
      };
      const shown = await calendar(a);
      expect(Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, shown.get(id)!.reason]))).toEqual({ noChannel: "no_channel", noAccount: "no_account", noPicture: "picture_needed", tall: "picture_shape", square: null, long: "text_too_long" });

      await t.setFlag("social_publishing", false);
      expect([...(await calendar(a)).values()].map((each) => each.reason)).toEqual([null, null, null, null, null, null]);
      t.clock.advance(61 * MINUTE);
      expect(await publisher().sweep()).toEqual({ missed: 0, sent: 0, checked: 0 });
      expect(simulator().published).toHaveLength(0);
    });

    it("a post whose channel has no account is not sent, with the reason; once connected, a person sends it again", async () => {
      const a = await setUp();
      const id = await post(a, { channel: "instagram", fileId: await picture(a, 1024, 1024) });
      await publisher().sweep();
      expect(await stored(id)).toMatchObject({ publishState: "failed", publishReason: "no_account" });
      expect(simulator().published).toHaveLength(0);

      await connect(a, "instagram");
      const sent = (await a.browser.post(`${a.posts}/${id}/publish`).expect(200)).body.data;
      expect(sent.publish).toMatchObject({ state: "published", reason: null });
      expect(simulator().published[0]).toMatchObject({ channel: "instagram", idempotencyKey: `${id}:1` });
      expect(simulator().published[0]!.picture?.bytes.length).toBeGreaterThan(0);
      // A picture the team made is handed over as a model's; one the person uploaded is not. The post's words say nothing of it.
      expect(simulator().published[0]!.picture?.generated).toBe(true);
      const own = await picture(a, 1024, 1024);
      await t.prisma.workspaceFile.update({ where: { id: own }, data: { kind: "photo" } });
      await post(a, { channel: "instagram", fileId: own, caption: "Our own photo" });
      await publisher().sweep();
      expect(simulator().published.at(-1)).toMatchObject({ text: "Our own photo\n\nShop now\n\n#gifts #winter", picture: { generated: false } });
      const [event] = await audits("post.sent_again");
      expect(event).toMatchObject({ actorType: "user", actorId: a.owner.id, targetType: "post", targetId: id, before: { state: "failed", reason: "no_account" } });
      expect(JSON.stringify(event)).not.toContain("Gift sets");
    });

    it("a post more than an hour late is missed; moved to a time still to come it is scheduled again", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      const late = await post(a, { minutes: -61 });
      const justInTime = await post(a, { minutes: -59 });

      expect(await publisher().sweep()).toEqual({ missed: 1, sent: 1, checked: 0 });
      expect(await stored(late)).toMatchObject({ publishState: "missed", publishReason: "missed" });
      expect((await stored(justInTime)).publishState).toBe("published");

      const move = { channel: "facebook", caption: "Gift sets are back", callToAction: null, hashtags: [], scheduledAt: new Date(t.clock.now().getTime() + 10 * MINUTE).toISOString() };
      expect((await a.browser.put(`${a.posts}/${late}`, move).expect(200)).body.data.publish).toMatchObject({ state: "scheduled", reason: null });
      t.clock.advance(11 * MINUTE);
      await publisher().sweep();
      expect(await stored(late)).toMatchObject({ publishState: "published", publishRound: 1 });
    });

    it("what the channel answers is kept as the post's reason; an account that lost its sign-in is marked", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      const refused = await post(a, { caption: "No {sim:refuse}" });
      const duplicate = await post(a, { caption: "Again {sim:duplicate}" });
      const reconnect = await post(a, { caption: "Lost {sim:reconnect}" });

      await publisher().sweep();
      expect((await stored(refused)).publishReason).toBe("channel_refused");
      expect((await stored(duplicate)).publishReason).toBe("duplicate");
      expect(await stored(reconnect)).toMatchObject({ publishState: "failed", publishReason: "reconnect_needed" });
      expect((await a.browser.get(a.social).expect(200)).body.data.accounts[0].state).toBe("reconnect_needed");

      // The next post is held by the account's state, before anything is sent.
      const next = await post(a, { minutes: 30 });
      expect((await calendar(a)).get(next)!.reason).toBe("reconnect_needed");
    });

    it("when the provider cannot be reached the post is tried three times, further apart, then fails", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      const id = await post(a, { caption: "Down {sim:down}" });

      await publisher().sweep();
      expect(await stored(id)).toMatchObject({ publishState: "scheduled", publishAttempts: 1 });
      // Not before its wait is over.
      t.clock.advance(MINUTE);
      expect((await publisher().sweep()).sent).toBe(0);
      t.clock.advance(MINUTE);
      await publisher().sweep();
      expect(await stored(id)).toMatchObject({ publishState: "scheduled", publishAttempts: 2 });
      t.clock.advance(5 * MINUTE);
      await publisher().sweep();
      expect(await stored(id)).toMatchObject({ publishState: "failed", publishReason: "service_down", publishAttempts: 3, publishRound: 0 });
    });

    it("a post the provider is still publishing gets its answer by webhook, once; or by asking after a few minutes", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      const byWebhook = await post(a, { caption: "One {sim:slow}" });
      const byAsking = await post(a, { caption: "Two {sim:slow}" });
      await publisher().sweep();
      const ref = (await stored(byWebhook)).providerPostRef!;
      expect(await stored(byWebhook)).toMatchObject({ publishState: "publishing" });
      expect((await calendar(a)).get(byWebhook)).toMatchObject({ state: "publishing", reason: null });

      await postWebhook({ type: "post", postRef: ref }, "evt-1").expect(204);
      const first = await stored(byWebhook);
      expect(first).toMatchObject({ publishState: "published" });
      expect(first.publishUrl).toContain("https://social.example.test/facebook/");
      t.clock.advance(MINUTE);
      await postWebhook({ type: "post", postRef: ref }, "evt-1").expect(204);
      expect((await stored(byWebhook)).publishedAt).toEqual(first.publishedAt);

      expect((await stored(byAsking)).publishState).toBe("publishing");
      t.clock.advance(3 * MINUTE);
      expect((await publisher().sweep()).checked).toBe(1);
      expect((await stored(byAsking)).publishState).toBe("published");
    });

    it("the webhook is refused unsigned or tampered; a signed one can mark an account to be connected again", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      const { accountRef } = await t.prisma.socialAccount.findFirstOrThrow();

      expect((await t.http().post("/v1/webhooks/social").send({ type: "account_disconnected", accountRef }).expect(401)).body.errorCode).toBe("unauthorized");
      const request = simulator().webhook({ type: "account_disconnected", accountRef });
      await t
        .http()
        .post("/v1/webhooks/social")
        .set({ ...(request.headers as Record<string, string>) })
        .send(request.rawBody.toString().replace("sim_acc", "sim_abc"))
        .expect(401);
      expect((await t.prisma.socialAccount.findFirstOrThrow()).state).toBe("connected");

      await postWebhook({ type: "account_disconnected", accountRef }).expect(204);
      await postWebhook({ type: "other" }).expect(204);
      expect((await t.prisma.socialAccount.findFirstOrThrow()).state).toBe("reconnect_needed");
    });
  });

  describe("staff", () => {
    let admin: Browser;
    beforeEach(async () => {
      await t.createStaff({ username: "test-admin-1", role: "admin" });
      admin = await newBrowser(t);
      await admin.signIn("test-admin-1");
    });

    it("see posts by state, failures by reason and accounts by channel, never a post's text or an account's handle", async () => {
      const a = await setUp();
      await connect(a, "facebook", "page-1");
      await post(a);
      await post(a, { caption: "Secret words {sim:refuse}" });
      await post(a, { channel: "instagram" });
      await post(a, { minutes: 500 });
      await publisher().sweep();

      const response = await admin.get("/v1/admin/social").expect(200);
      const numbers = response.body.data;
      expect(numbers.providerConfigured).toBe(true);
      expect(Object.fromEntries(numbers.byState.map((row: { state: string; posts: number }) => [row.state, row.posts]))).toEqual({ scheduled: 1, publishing: 0, published: 1, failed: 2, missed: 0 });
      expect(numbers.byReason).toEqual(expect.arrayContaining([{ reason: "channel_refused", posts: 1 }, { reason: "no_account", posts: 1 }]));
      expect(numbers.byChannel.find((row: { channel: string }) => row.channel === "facebook")).toEqual({ channel: "facebook", accounts: 1, reconnectNeeded: 0 });
      expect(numbers.attention).toHaveLength(2);
      expect(numbers.attention[0]).toMatchObject({ workspaceId: a.workspaceId, workspaceName: "Test Business 1", accountId: a.accountId, state: "failed", stuck: false });
      expect(JSON.stringify(response.body)).not.toContain("Secret words");
      expect(JSON.stringify(response.body)).not.toContain("Simulated Page");

      await a.browser.get("/v1/admin/social").expect(401);
    });

    it("send a failed post again, audited; one that did not fail is refused", async () => {
      const a = await setUp();
      const id = await post(a);
      const fine = await post(a, { minutes: 500 });
      await publisher().sweep();
      await connect(a, "facebook", "page-1");

      const numbers = (await admin.post(`/v1/admin/social/posts/${id}/retry`).expect(200)).body.data;
      expect(numbers.attention).toEqual([]);
      expect((await stored(id)).publishState).toBe("published");
      const [event] = await audits("post.retried");
      expect(event).toMatchObject({ actorType: "staff", targetType: "post", targetId: id });

      expect((await admin.post(`/v1/admin/social/posts/${fine}/retry`).expect(409)).body.errorCode).toBe("post_not_sendable");
      await t.setFlag("social_publishing", false);
      expect((await admin.post(`/v1/admin/social/posts/${id}/retry`).expect(403)).body.errorCode).toBe("social_closed");
    });
  });
});
