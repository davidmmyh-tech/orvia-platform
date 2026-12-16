import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { describeSocialProviderContract } from "../contract/social.contract";
import { describeSocialWebhookContract, SOCIAL_WEBHOOK_TEST_NOW, TEST_SOCIAL_WEBHOOK_SECRET } from "../contract/social-webhook.contract";
import { SocialErrorCode, type SocialPost } from "../social.port";
import { SIMULATED_SOCIAL_MARKERS } from "./simulated-social.adapter";
import { signStandardWebhook } from "./standard-webhook";
import { ZERNIO_API_URL, ZernioSocialProvider } from "./zernio.adapter";

const API_KEY = "sk_test_key_not_real_0000000000000000";

interface SentRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

type Json = Record<string, unknown>;

/**
 * An in-memory stand-in for Zernio's API v2, with only what the adapter calls. It behaves as the
 * social contract asks: Facebook offers two pages, LinkedIn the member and a company, Instagram and
 * TikTok connect at once, and a post's text may carry the simulator's markers.
 * `script` replaces the next answers, for status mapping tests.
 */
function fakeZernio(script: Array<() => Response> = []) {
  const requests: SentRequest[] = [];
  const profiles = new Map<string, string>();
  const connections = new Map<string, Json>();
  const accounts = new Map<string, Json>();
  const posts = new Map<string, Json>();
  const byKey = new Map<string, string>();
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const error = (status: number, code: string) => json(status, { error: { code, type: "invalid_request_error", message: "A message for developers" } });
  const choices: Record<string, Json[]> = {
    facebook: [
      { id: "page-1", name: "Fake Page One", kind: "page", detail: null, pictureUrl: null, metadata: {} },
      { id: "page-2", name: "Fake Page Two", kind: "page", detail: null, pictureUrl: null, metadata: {} },
    ],
    linkedin: [
      { id: "member", name: "Fake Member", kind: "member", detail: null, pictureUrl: null, metadata: {} },
      { id: "company", name: "Fake Company", kind: "organization", detail: null, pictureUrl: null, metadata: {} },
    ],
  };
  const addAccount = (platform: string, displayName: string) => {
    const id = `acc_${accounts.size + 1}`;
    accounts.set(id, { id, platform, username: `fake_${platform}`, displayName, isActive: true, needsReconnection: false });
    return id;
  };

  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const isJson = headers["content-type"] === "application/json";
    const body = isJson ? (JSON.parse(String(init?.body)) as Json) : init?.body;
    const method = init?.method ?? "GET";
    const path = url.href.slice(ZERNIO_API_URL.length);
    requests.push({ method, path, headers, body });

    const next = script.shift();
    if (next) return next();
    // A picture too large for one call is put at the signed address the upload answered.
    if (url.href.startsWith("https://uploads.example.test/") && method === "PUT") return new Response(null, { status: 200 });
    if (!url.href.startsWith(ZERNIO_API_URL)) return error(404, "not_found");
    if (headers.authorization !== `Bearer ${API_KEY}`) return error(401, "invalid_credentials");
    const [, resource, id, action] = url.pathname.slice("/v2".length).split("/");
    const sent = (isJson ? body : {}) as Json;

    if (resource === "profiles" && method === "GET") {
      const found = profiles.get(url.searchParams.get("externalId") ?? "");
      return json(200, { data: found ? [{ id: found }] : [], pagination: { nextCursor: null, hasMore: false } });
    }
    if (resource === "profiles" && method === "POST") {
      // The real API refuses a create without the key (seen 2026-12-16).
      if (!headers["idempotency-key"]) return error(400, "idempotency_key_required");
      if (profiles.has(String(sent.externalId))) return error(409, "profile_external_id_conflict");
      profiles.set(String(sent.externalId), `prof_${profiles.size + 1}`);
      return json(201, { id: profiles.get(String(sent.externalId)), name: sent.name });
    }
    if (resource === "connections" && method === "POST" && !id) {
      const connection = { id: `con_${connections.size + 1}`, platform: sent.platform, profileId: sent.profileId, status: "awaiting_authorization", accountIds: [], options: null, error: null };
      connections.set(connection.id, connection);
      return json(201, { ...connection, authUrl: `https://platform.example.test/oauth?state=${connection.id}` });
    }
    if (resource === "connections" && id) {
      const connection = connections.get(id);
      if (!connection) return error(404, "connection_not_found");
      const options = choices[String(connection.platform)];
      if (method === "GET") {
        // The person has signed in by the time we ask.
        if (connection.status === "awaiting_authorization") Object.assign(connection, options ? { status: "awaiting_selection", options } : { status: "connected", accountIds: [addAccount(String(connection.platform), "Fake account")] });
        return json(200, connection);
      }
      if (action === "complete") {
        const chosen = options?.find((option) => option.id === (sent.optionIds as string[])[0]);
        if (!chosen) return error(400, "invalid_field_value");
        Object.assign(connection, { status: "connected", options: null, accountIds: [addAccount(String(connection.platform), String(chosen.name))] });
        return json(200, connection);
      }
    }
    if (resource === "accounts" && id) {
      const account = accounts.get(id);
      if (!account) return error(404, "account_not_found");
      if (method === "DELETE") {
        accounts.delete(id);
        return json(202, { id: "job_1", status: "pending" });
      }
      if (action === "publishing-limits") return json(200, { platform: "tiktok", canPostMore: true, creator: { nickname: "Fake", isVerified: false }, privacyLevels: [{ value: "PUBLIC_TO_EVERYONE", label: "Everyone" }, { value: "SELF_ONLY", label: "Only me" }], postingLimits: { maxVideoDurationSec: 600, interactionSettings: {} } });
      return json(200, account);
    }
    if (resource === "media" && method === "POST" && url.pathname.endsWith("/complete")) return json(200, { id: "upl_1", url: "https://media.example.test/large.jpg", status: "completed" });
    if (resource === "media" && method === "POST") {
      if (!headers["idempotency-key"]) return error(400, "idempotency_key_required");
      if (isJson) return json(201, { id: "upl_1", uploadUrl: "https://uploads.example.test/upl_1?signature=test", url: "https://media.example.test/large.jpg", expiresIn: 3600 });
      return json(201, { id: "upl_1", uploadUrl: "", url: `https://media.example.test/${headers["x-filename"]}`, expiresIn: 3600, status: "completed" });
    }
    if (resource === "posts" && method === "POST") {
      const content = String(sent.content);
      const target = (sent.platforms as Json[])[0]!;
      if (content.includes(SIMULATED_SOCIAL_MARKERS.down)) return error(503, "temporarily_unavailable");
      if (content.includes(SIMULATED_SOCIAL_MARKERS.duplicate)) return error(409, "duplicate_content");
      if (content.includes(SIMULATED_SOCIAL_MARKERS.reconnect)) return error(403, "account_disconnected");
      if (!sent.mediaItems && ["instagram", "tiktok"].includes(String(target.platform))) return error(400, "media_required");
      const key = headers["idempotency-key"] ?? "";
      const existing = posts.get(byKey.get(key) ?? "");
      if (existing) return json(200, existing);
      const postId = `post_${posts.size + 1}`;
      const refused = content.includes(SIMULATED_SOCIAL_MARKERS.refuse);
      const leg = refused
        ? { ...target, status: "failed", platformPostUrl: null, error: { message: "Refused", category: "user_content", source: "user" } }
        : { ...target, status: "published", platformPostUrl: `https://${String(target.platform)}.example.test/p/${postId}`, error: null };
      const post = { id: postId, status: refused ? "failed" : "published", platforms: [leg], metadata: sent.metadata };
      posts.set(postId, post);
      byKey.set(key, postId);
      // A slow post answers before the channel does.
      return json(201, content.includes(SIMULATED_SOCIAL_MARKERS.slow) ? { ...post, status: "publishing", platforms: [{ ...target, status: "processing", platformPostUrl: null, error: null }] } : post);
    }
    if (resource === "posts" && id && method === "GET") return posts.has(id) ? json(200, posts.get(id)) : error(404, "post_not_found");
    return error(404, "not_found");
  }) as typeof globalThis.fetch;

  return { fetch, requests };
}

const noSleep = async () => undefined;
const zernio = (log: ProviderLog, fake = fakeZernio()) => new ZernioSocialProvider({ apiKey: API_KEY, log, fetch: fake.fetch, sleep: noSleep });

describeSocialProviderContract("zernio", (log) => zernio(log));

const published: SocialPost = { ref: "post_1", state: "published", url: "https://instagram.example.test/p/post_1", failure: null, reference: "test-post-1" };
const failed: SocialPost = { ref: "post_2", state: "failed", url: null, failure: "content_refused", reference: "test-post-2" };
const wire = (post: SocialPost) => ({
  id: post.ref,
  status: post.state,
  platforms: [{ platform: "instagram", accountId: "acc_1", status: post.state, platformPostUrl: post.url, error: post.failure ? { message: "Refused", category: "user_content", source: "user" } : null }],
  metadata: { reference: post.reference },
});

describeSocialWebhookContract("zernio", () => ({
  provider: new ZernioSocialProvider({ apiKey: API_KEY, log: recordingLog(), webhookSecret: TEST_SOCIAL_WEBHOOK_SECRET, now: () => SOCIAL_WEBHOOK_TEST_NOW, fetch: fakeZernio().fetch }),
  body: (event) => {
    const envelope = { id: "evt_body_id", apiVersion: 2, createdAt: "2026-01-05T09:00:00.000Z" };
    if (event.type === "published" || event.type === "failed") return JSON.stringify({ ...envelope, type: `post.${event.type}`, data: { object: wire(event.post) } });
    if (event.type === "account_disconnected") return JSON.stringify({ ...envelope, type: "account.disconnected", data: { reason: { type: "unintentional" }, object: { id: event.accountRef, platform: "instagram" } } });
    return JSON.stringify({ ...envelope, type: "comment.received", data: { object: { id: "comment_1" } } });
  },
  posts: { published, failed },
}));

describe("ZernioSocialProvider", () => {
  const picture = { bytes: Buffer.from("89504e470d0a1a0a", "hex"), mimeType: "image/png" as const };
  const connect = async (provider: ZernioSocialProvider, channel: "instagram" | "tiktok") => {
    const started = await provider.connect({ groupRef: (await provider.group("test-workspace-1")).groupRef, channel, returnUrl: "https://app.example.test/back" });
    return (await provider.connection(started.ref)).accountRef!;
  };

  it("makes a workspace's group once, named by our key, and finds it again", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    await provider.group("test-workspace-1");
    await provider.group("test-workspace-1");
    expect(fake.requests.map((request) => `${request.method} ${request.path}`)).toEqual(["GET /profiles?externalId=test-workspace-1", "POST /profiles", "GET /profiles?externalId=test-workspace-1"]);
    expect(fake.requests[1]?.body).toEqual({ name: "test-workspace-1", externalId: "test-workspace-1" });
    expect(fake.requests[0]?.headers.authorization).toBe(`Bearer ${API_KEY}`);
  });

  it("a group made by another copy of us in between is found, not an error", async () => {
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    const fake = fakeZernio([() => json(200, { data: [] }), () => json(409, { error: { code: "profile_external_id_conflict" } }), () => json(200, { data: [{ id: "prof_raced" }] })]);
    expect(await zernio(recordingLog(), fake).group("test-workspace-1")).toEqual({ groupRef: "prof_raced" });
  });

  it("asks only to post, with the choice of a Page left to us", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const started = await provider.connect({ groupRef: "prof_1", channel: "facebook", returnUrl: "https://app.example.test/back" });
    expect(fake.requests[0]).toMatchObject({ method: "POST", path: "/connections", body: { platform: "facebook", profileId: "prof_1", redirectUrl: "https://app.example.test/back", scopes: ["posting"], hostedSelection: false } });
    expect(started.signInUrl).toBe("https://platform.example.test/oauth?state=con_1");
  });

  it("a picture too large for one call is put at the address the upload answers, without our key, then confirmed", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "instagram");
    fake.requests.length = 0;
    const large = { bytes: Buffer.alloc(5 * 1024 * 1024, 1), mimeType: "image/jpeg" as const };
    await provider.publish({ accountRef, channel: "instagram", text: "Test caption", picture: large, idempotencyKey: "test-post-1:1", reference: "test-post-1" });

    const [start, put, complete, post] = fake.requests;
    expect(start).toMatchObject({ method: "POST", path: "/media/uploads", headers: { "idempotency-key": "picture:test-post-1:1" }, body: { filename: "picture.jpg", contentType: "image/jpeg", size: large.bytes.length } });
    expect(put).toMatchObject({ method: "PUT", headers: { "content-type": "image/jpeg" } });
    expect(put!.headers.authorization).toBeUndefined();
    expect((put!.body as Uint8Array).length).toBe(large.bytes.length);
    expect(complete).toMatchObject({ method: "POST", path: "/media/uploads/upl_1/complete" });
    expect((post!.body as { mediaItems: unknown }).mediaItems).toEqual([{ type: "image", url: "https://media.example.test/large.jpg" }]);
  });

  it("sends the picture as bytes, then publishes at once with the key, never scheduled", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "instagram");
    fake.requests.length = 0;
    await provider.publish({ accountRef, channel: "instagram", text: "Test caption", picture, idempotencyKey: "test-post-1:1", reference: "test-post-1" });

    const [upload, post] = fake.requests;
    expect(upload).toMatchObject({ method: "POST", path: "/media/uploads", headers: { "content-type": "application/octet-stream", "x-filename": "picture.png", "idempotency-key": "picture:test-post-1:1" } });
    expect(Buffer.from(upload!.body as Uint8Array)).toEqual(picture.bytes);
    expect(post).toMatchObject({ method: "POST", path: "/posts", headers: { "idempotency-key": "test-post-1:1" } });
    expect(post!.body).toEqual({
      content: "Test caption",
      mediaItems: [{ type: "image", url: "https://media.example.test/picture.png" }],
      platforms: [{ platform: "instagram", accountId: accountRef }],
      publishNow: true,
      metadata: { reference: "test-post-1" },
    });
  });

  it("sends TikTok's choices and the person's agreement with a TikTok post", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "tiktok");
    await provider.publish({ accountRef, channel: "tiktok", text: "Test caption", picture: { ...picture, mimeType: "image/jpeg" }, idempotencyKey: "test-post-1:1", reference: "test-post-1", tiktok: { audience: "SELF_ONLY", allowComments: false } });
    expect((fake.requests.at(-1)!.body as { platforms: unknown[] }).platforms).toEqual([{ platform: "tiktok", accountId: accountRef, platformOptions: { privacyLevel: "SELF_ONLY", allowComment: false, contentPreviewConfirmed: true, expressConsentGiven: true } }]);
    expect(fake.requests.at(-2)!.headers["x-filename"]).toBe("picture.jpg");
    expect(await provider.accountOptions(accountRef, "tiktok")).toEqual({ audiences: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"] });
  });

  it("reads an account that must be connected again", async () => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    const fake = fakeZernio([() => json({ id: "acc_1", platform: "linkedin", username: "fake", displayName: "Fake", isActive: true, needsReconnection: true }), () => json({ id: "acc_1", platform: "youtube" })]);
    const provider = zernio(recordingLog(), fake);
    expect(await provider.account("acc_1")).toMatchObject({ channel: "linkedin", state: "reconnect_needed" });
    // A platform we do not serve is an answer we cannot use.
    expect(await provider.account("acc_1").catch((caught: unknown) => caught)).toMatchObject({ errorCode: ProviderErrorCode.badResponse });
  });

  it("says why a channel refused a post, in our words", async () => {
    const leg = (category: string) => () => new Response(JSON.stringify({ id: "post_1", status: "failed", platforms: [{ status: "failed", error: { category } }] }), { status: 200 });
    const fake = fakeZernio([leg("auth_expired"), leg("platform_rate_limit"), leg("platform_error"), leg("account_issue"), leg("something_new")]);
    const provider = zernio(recordingLog(), fake);
    const failures = [];
    for (let index = 0; index < 5; index += 1) failures.push((await provider.post("post_1")).failure);
    expect(failures).toEqual(["reconnect_needed", "channel_limit", "channel_down", "channel_refused", "unknown"]);
  });

  it("maps Zernio's refusals to our errors", async () => {
    const answer = (status: number, code: string) => () => new Response(JSON.stringify({ error: { code } }), { status });
    const cases: Array<[number, string, typeof ProviderRejected | typeof ProviderUnavailable, string]> = [
      [401, "invalid_credentials", ProviderRejected, ProviderErrorCode.authFailed],
      [402, "payment_required", ProviderRejected, SocialErrorCode.planRefused],
      [403, "profile_limit_exceeded", ProviderRejected, SocialErrorCode.planRefused],
      [422, "account_restricted", ProviderRejected, SocialErrorCode.reconnectNeeded],
      [400, "invalid_field_value", ProviderRejected, ProviderErrorCode.invalidRequest],
    ];
    for (const [status, code, kind, errorCode] of cases) {
      const error = await zernio(recordingLog(), fakeZernio([answer(status, code)])).post("post_1").catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(kind);
      expect(error).toMatchObject({ errorCode, vendorCode: code });
    }
  });

  it("tries again while Zernio is busy or still handling the same key, then answers", async () => {
    const busy = (status: number, code: string) => () => new Response(JSON.stringify({ error: { code } }), { status });
    const fake = fakeZernio([busy(429, "rate_limited"), busy(409, "idempotency_conflict"), () => new Response(JSON.stringify(wire(published)), { status: 200 })]);
    expect(await zernio(recordingLog(), fake).publish({ accountRef: "acc_1", channel: "facebook", text: "Test", picture: null, idempotencyKey: "test-post-1:1", reference: "test-post-1" })).toEqual(published);
    expect(fake.requests).toHaveLength(3);
  });

  it("ignores Zernio's test samples, and leaves a post too large to send for us to read", () => {
    const provider = new ZernioSocialProvider({ apiKey: API_KEY, log: recordingLog(), webhookSecret: TEST_SOCIAL_WEBHOOK_SECRET, now: () => SOCIAL_WEBHOOK_TEST_NOW, fetch: fakeZernio().fetch });
    const signed = (body: object) => signStandardWebhook(JSON.stringify(body), TEST_SOCIAL_WEBHOOK_SECRET, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW);
    expect(provider.readWebhook(signed({ type: "post.published", test: true, data: { object: wire(published) } })).kind).toBe("ignored");
    expect(provider.readWebhook(signed({ type: "post.failed", dataTruncated: true, data: { object: { id: "post_9", type: "post" } } }))).toEqual({ kind: "post", eventId: "evt_test_1", postRef: "post_9", post: null });
  });
});
