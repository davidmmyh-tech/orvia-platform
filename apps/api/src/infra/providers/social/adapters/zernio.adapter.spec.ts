import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { contractVideo, describeSocialProviderContract } from "../contract/social.contract";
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

/** The first bytes of a PNG, as a channel's picture server would send them. */
const PNG_BYTES = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const PUBLIC_ADDRESS = "93.184.216.34";
const DAY_MS = 86_400_000;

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
    // A video arrives as a stream: read to its end, as storage would, and kept as its bytes.
    const body = isJson ? (JSON.parse(String(init?.body)) as Json) : init?.body instanceof ReadableStream ? Buffer.from(await new Response(init.body).arrayBuffer()) : init?.body;
    const method = init?.method ?? "GET";
    const path = url.href.slice(ZERNIO_API_URL.length);
    requests.push({ method, path, headers, body });

    const next = script.shift();
    if (next) return next();
    // A channel's own picture server: not Zernio, and never sent our key.
    if (url.hostname === "cdn.example.test") return url.pathname.endsWith("/gone.jpg") ? new Response(null, { status: 404 }) : new Response(new Uint8Array(PNG_BYTES), { status: 200, headers: { "content-length": String(PNG_BYTES.length) } });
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
    if (resource === "jobs" && id) return json(200, { id, type: "external_posts_sync", status: "succeeded", progress: { done: 1, total: 1 }, result: null, errors: [] });
    if (resource === "metrics" && id === "posts") {
      const row = (over: Json): Json => ({ postId: null, externalPostId: null, profileId: "prof_1", platformPostId: null, platformPostUrl: null, publishedAt: null, lastSyncedAt: new Date().toISOString(), syncStatus: "synced", syncError: null, isOwner: true, isAd: false, ...over });
      const numbers = { impressions: 130, reach: 100, likes: 9, comments: 2, shares: 1, saves: 3, clicks: null, views: 110, engagement: 15, engagementRate: 15 };
      const byId = url.searchParams.get("postId");
      if (byId !== null) {
        const rows = byId.split(",").flatMap((postId) => {
          const post = posts.get(postId);
          const leg = (post?.platforms as Json[] | undefined)?.[0];
          return post && leg?.status === "published" ? [row({ postId, accountId: leg.accountId, platform: leg.platform, platformPostId: `pp_${postId}`, platformPostUrl: leg.platformPostUrl, metrics: numbers })] : [];
        });
        return json(200, { data: rows, pagination: { nextCursor: null, hasMore: false }, meta: {} });
      }
      const accountId = url.searchParams.get("accountId") ?? "";
      const account = accounts.get(accountId);
      if (!account) return error(404, "account_not_found");
      // A post made outside Zernio every other day of the window, newest first, ten to a page.
      const all: Json[] = [];
      for (let day = Date.parse(url.searchParams.get("toDate")!), index = 0; day >= Date.parse(url.searchParams.get("fromDate")!); day -= 2 * DAY_MS, index += 1) {
        const name = new Date(day).toISOString().slice(0, 10);
        const video = index % 3 === 1;
        all.push(row({ externalPostId: `ext_${accountId}_${name}`, accountId, platform: account.platform, platformPostId: `pp_${accountId}_${name}`, platformPostUrl: `https://${String(account.platform)}.example.test/p/${name}`, publishedAt: new Date(day).toISOString(), metrics: { ...numbers, ...(video ? { averageWatchTime: 12, completionRate: 40 } : {}) }, post: { content: `Fake caption of ${name}`, thumbnailUrl: `https://cdn.example.test/${name}.jpg`, mediaType: video ? "video" : "image", mediaItems: [{ type: video ? "video" : "image", url: `https://cdn.example.test/full/${name}`, thumbnail: null }], videoDurationSeconds: video ? 30 : null } }));
      }
      const start = Number(url.searchParams.get("cursor") ?? 0);
      return json(200, { data: all.slice(start, start + 10), pagination: { nextCursor: start + 10 < all.length ? String(start + 10) : null, hasMore: start + 10 < all.length }, meta: {} });
    }
    if (resource === "metrics" && id === "accounts") {
      const data: Json[] = [];
      for (let day = Date.parse(url.searchParams.get("fromDate")!), index = 0; day <= Date.parse(url.searchParams.get("toDate")!); day += DAY_MS, index += 1) {
        data.push({ date: new Date(day).toISOString().slice(0, 10), accountId: url.searchParams.get("accountId"), platform: "facebook", profileId: "prof_1", username: "fake_facebook", metrics: { followers: 1000 + index, impressions: 500, reach: 400, likes: 20, comments: 3, shares: 1, saves: null, clicks: 5, views: 450, postCount: index % 2 } });
      }
      // Newest first, to see that the adapter puts the days in order.
      return json(200, { data: data.reverse(), pagination: { nextCursor: null, hasMore: false }, meta: {} });
    }
    if (resource === "metrics" && id === "insights") {
      const account = accounts.get(url.searchParams.get("accountId") ?? "");
      if (!account) return error(404, "account_not_found");
      if (account.displayName === "Fake Member") return error(400, "platform_not_supported");
      const segment = (breakdown: string, dimension: string, followers: number) => ({ date: null, breakdown, dimension, metrics: { followers } });
      return json(200, { data: [segment("age", "18-24", 300), segment("age", "25-34", 700), segment("gender", "F", 600), segment("gender", "M", 400), segment("country", "EG", 800), segment("city", "Cairo", 500), segment("language", "ar", 900)], pagination: { nextCursor: null, hasMore: false }, meta: { units: { followers: { unit: "count", currency: null } } } });
    }
    if (resource === "comments" && method === "GET") {
      const postId = url.searchParams.get("postId") ?? "";
      const comment = (number: number, replies: Json[] = []): Json => ({ id: `${url.searchParams.get("accountId") ?? ""}:${postId}:c${String(number)}`, platformCommentId: `c${String(number)}`, message: `Fake comment ${String(number)}`, createdTime: "2026-12-03T16:42:10.000Z", from: { id: "u1", name: `Fake Writer ${String(number)}` }, likeCount: number, replyCount: replies.length, replies });
      const second = url.searchParams.get("cursor") === "page-2";
      return json(200, { data: second ? [comment(3)] : [comment(1, [comment(11, [comment(111)])]), comment(2)], pagination: { nextCursor: second ? null : "page-2", hasMore: !second }, meta: { platform: "instagram" } });
    }
    if (resource === "accounts" && id) {
      const account = accounts.get(id);
      if (!account) return error(404, "account_not_found");
      if (action === "external-posts") return account.displayName === "Fake Member" ? error(400, "missing_required_field") : headers["idempotency-key"] ? json(202, { id: `job_${id}`, status: "queued", type: "external_posts_sync", progress: { done: 0, total: 1 }, result: null, errors: [] }) : error(400, "idempotency_key_required");
      if (method === "DELETE") {
        accounts.delete(id);
        return json(202, { id: "job_1", status: "pending" });
      }
      if (action === "publishing-limits") return json(200, { platform: "tiktok", canPostMore: true, creator: { nickname: "Fake", isVerified: false }, privacyLevels: [{ value: "PUBLIC_TO_EVERYONE", label: "Everyone" }, { value: "SELF_ONLY", label: "Only me" }], postingLimits: { maxVideoDurationSec: 600, interactionSettings: {} } });
      return json(200, account);
    }
    if (resource === "media" && method === "POST" && url.pathname.endsWith("/complete")) return json(200, { id: action, url: action === "upl_video" ? "https://media.example.test/video.mp4" : "https://media.example.test/large.jpg", status: "completed" });
    if (resource === "media" && method === "POST") {
      if (!headers["idempotency-key"]) return error(400, "idempotency_key_required");
      if (isJson && sent.contentType === "video/mp4") return json(201, { id: "upl_video", uploadUrl: "https://uploads.example.test/upl_video?signature=test", url: "https://media.example.test/video.mp4", expiresIn: 3600 });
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
      if (content.includes(SIMULATED_SOCIAL_MARKERS.noVideo) && (sent.mediaItems as Json[] | undefined)?.[0]?.type === "video") return error(400, "media_empty_or_corrupt");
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
const zernio = (log: ProviderLog, fake = fakeZernio(), resolve: (host: string) => Promise<string[]> = async () => [PUBLIC_ADDRESS]) => new ZernioSocialProvider({ apiKey: API_KEY, log, fetch: fake.fetch, sleep: noSleep, resolve });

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
    if (event.type === "numbers_changed") return JSON.stringify({ ...envelope, type: "analytics.synced", data: { object: { id: event.accountRef, accountId: event.accountRef, syncedAt: "2026-01-05T08:59:00.000Z", postsUpdated: 3 } } });
    return JSON.stringify({ ...envelope, type: "comment.received", data: { object: { id: "comment_1" } } });
  },
  posts: { published, failed },
}));

describe("ZernioSocialProvider", () => {
  const picture = { bytes: Buffer.from("89504e470d0a1a0a", "hex"), mimeType: "image/png" as const, generated: false };
  const connect = async (provider: ZernioSocialProvider, channel: "instagram" | "tiktok") => {
    const started = await provider.connect({ groupRef: (await provider.group("test-workspace-1")).groupRef, channel, returnUrl: "https://app.example.test/back" });
    return (await provider.connection(started.ref)).accountRef!;
  };
  /** Facebook and LinkedIn ask which place to connect: the first one offered. */
  const connectPlace = async (provider: ZernioSocialProvider, channel: "facebook" | "linkedin") => {
    const started = await provider.connect({ groupRef: (await provider.group("test-workspace-1")).groupRef, channel, returnUrl: "https://app.example.test/back" });
    const back = await provider.connection(started.ref);
    return (await provider.choose(started.ref, back.options[0]!.id)).accountRef!;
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
    const large = { bytes: Buffer.alloc(5 * 1024 * 1024, 1), mimeType: "image/jpeg" as const, generated: false };
    await provider.publish({ accountRef, channel: "instagram", text: "Test caption", picture: large, video: null, idempotencyKey: "test-post-1:1", reference: "test-post-1" });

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
    await provider.publish({ accountRef, channel: "instagram", text: "Test caption", picture, video: null, idempotencyKey: "test-post-1:1", reference: "test-post-1" });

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

  it("puts a video at its signed address as a stream with its length, never our key, and publishes a Reel with the picture as its cover", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "instagram");
    fake.requests.length = 0;
    const video = contractVideo();
    await provider.publish({ accountRef, channel: "instagram", text: "Test caption", picture, video, idempotencyKey: "test-post-1:1", reference: "test-post-1" });

    const [cover, start, put, complete, post] = fake.requests;
    expect(cover).toMatchObject({ method: "POST", path: "/media/uploads", headers: { "x-filename": "picture.png", "idempotency-key": "picture:test-post-1:1" } });
    expect(start).toMatchObject({ method: "POST", path: "/media/uploads", headers: { "idempotency-key": "video:test-post-1:1" }, body: { filename: "video.mp4", contentType: "video/mp4", size: video.sizeBytes } });
    expect(put).toMatchObject({ method: "PUT", headers: { "content-type": "video/mp4", "content-length": String(video.sizeBytes) } });
    expect(put!.headers.authorization).toBeUndefined();
    expect((put!.body as Buffer).length).toBe(video.sizeBytes);
    expect(complete).toMatchObject({ method: "POST", path: "/media/uploads/upl_video/complete" });
    expect(post!.body).toEqual({
      content: "Test caption",
      mediaItems: [{ type: "video", url: "https://media.example.test/video.mp4" }],
      platforms: [{ platform: "instagram", accountId: accountRef, platformOptions: { thumbnailUrl: "https://media.example.test/picture.png", isAiGenerated: true } }],
      publishNow: true,
      metadata: { reference: "test-post-1" },
    });
  });

  it("gives Facebook and LinkedIn the cover with the video itself, and says a model made it only where there is a field for it", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const sentTo = async (channel: "facebook" | "linkedin", generated: boolean) => {
      const accountRef = await connectPlace(provider, channel);
      await provider.publish({ accountRef, channel, text: "Test caption", picture, video: contractVideo({ generated }), idempotencyKey: `test-${channel}-${String(generated)}:1`, reference: "test-post-1" });
      const body = fake.requests.at(-1)!.body as { mediaItems: unknown; platforms: Array<{ platformOptions?: unknown }> };
      return { mediaItems: body.mediaItems, platformOptions: body.platforms[0]!.platformOptions };
    };
    const withCover = [{ type: "video", url: "https://media.example.test/video.mp4", thumbnail: "https://media.example.test/picture.png" }];
    expect(await sentTo("facebook", true)).toEqual({ mediaItems: withCover, platformOptions: { isAiGenerated: true } });
    expect(await sentTo("facebook", false)).toEqual({ mediaItems: withCover, platformOptions: undefined });
    expect(await sentTo("linkedin", true)).toEqual({ mediaItems: withCover, platformOptions: undefined });
  });

  it("says a picture is a model's to Instagram and Facebook, never to TikTok or LinkedIn, and nothing for a person's own", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const optionsFor = async (channel: "instagram" | "facebook" | "linkedin" | "tiktok", generated: boolean, video: ReturnType<typeof contractVideo> | null = null) => {
      const accountRef = channel === "facebook" || channel === "linkedin" ? await connectPlace(provider, channel) : await connect(provider, channel);
      await provider.publish({ accountRef, channel, text: "Test caption", picture: { ...picture, generated }, video, idempotencyKey: `test-${channel}-${String(generated)}:1`, reference: "test-post-1" });
      const body = fake.requests.at(-1)!.body as { content: string; platforms: Array<{ platformOptions?: unknown }> };
      // The label is the channel's: nothing is added to the post's words.
      expect(body.content).toBe("Test caption");
      return body.platforms[0]!.platformOptions;
    };
    expect(await optionsFor("instagram", true)).toEqual({ isAiGenerated: true });
    expect(await optionsFor("facebook", true)).toEqual({ isAiGenerated: true });
    expect(await optionsFor("tiktok", true)).toBeUndefined();
    expect(await optionsFor("linkedin", true)).toBeUndefined();
    for (const channel of ["instagram", "facebook"] as const) expect(await optionsFor(channel, false)).toBeUndefined();
    // A cover keeps the video's own rule, whoever made the cover.
    expect(await optionsFor("facebook", true, contractVideo({ generated: false }))).toBeUndefined();
    expect(await optionsFor("facebook", false, contractVideo({ generated: true }))).toEqual({ isAiGenerated: true });
  });

  it("asks what TikTok allows the account for a video first, sends no cover, and allows no duet or stitch", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "tiktok");
    fake.requests.length = 0;
    await provider.publish({ accountRef, channel: "tiktok", text: "Test caption", picture, video: contractVideo(), idempotencyKey: "test-post-1:1", reference: "test-post-1", tiktok: { audience: "SELF_ONLY", allowComments: true } });

    expect(fake.requests.map((request) => (request.method === "PUT" ? "PUT" : `${request.method} ${request.path.split("?")[0]!}`))).toEqual([`GET /accounts/${accountRef}/publishing-limits`, "POST /media/uploads", "PUT", "POST /media/uploads/upl_video/complete", "POST /posts"]);
    expect(fake.requests[0]!.path).toBe(`/accounts/${accountRef}/publishing-limits?mediaType=video`);
    expect((fake.requests.at(-1)!.body as { mediaItems: unknown; platforms: unknown[] })).toMatchObject({
      mediaItems: [{ type: "video", url: "https://media.example.test/video.mp4" }],
      platforms: [{ platform: "tiktok", accountId: accountRef, platformOptions: { privacyLevel: "SELF_ONLY", allowComment: true, contentPreviewConfirmed: true, expressConsentGiven: true, allowDuet: false, allowStitch: false, videoMadeWithAi: true } }],
    });
  });

  it("opens the video again for a try of the upload that failed, and refuses one Zernio cannot read", async () => {
    const started = () => new Response(JSON.stringify({ id: "upl_video", uploadUrl: "https://uploads.example.test/upl_video?signature=test", url: "https://media.example.test/video.mp4", expiresIn: 3600 }), { status: 201 });
    const again = fakeZernio([started, () => new Response(null, { status: 503 })]);
    const video = contractVideo();
    expect((await zernio(recordingLog(), again).publish({ accountRef: "acc_1", channel: "linkedin", text: "Test", picture: null, video, idempotencyKey: "test-post-1:1", reference: "test-post-1" })).state).toBe("published");
    expect(video.opened()).toBe(2);
    expect(again.requests.filter((request) => request.method === "PUT").map((request) => (request.body as Buffer).length)).toEqual([video.sizeBytes, video.sizeBytes]);

    const unreadable = fakeZernio([started, () => new Response(null, { status: 200 }), () => new Response(JSON.stringify({ error: { code: "media_empty_or_corrupt" } }), { status: 400 })]);
    const error = await zernio(recordingLog(), unreadable).publish({ accountRef: "acc_1", channel: "linkedin", text: "Test", picture: null, video: contractVideo(), idempotencyKey: "test-post-2:1", reference: "test-post-2" }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProviderRejected);
    expect(error).toMatchObject({ errorCode: SocialErrorCode.videoRefused, vendorCode: "media_empty_or_corrupt" });
  });

  it("sends TikTok's choices and the person's agreement with a TikTok post", async () => {
    const fake = fakeZernio();
    const provider = zernio(recordingLog(), fake);
    const accountRef = await connect(provider, "tiktok");
    await provider.publish({ accountRef, channel: "tiktok", text: "Test caption", picture: { ...picture, mimeType: "image/jpeg" }, video: null, idempotencyKey: "test-post-1:1", reference: "test-post-1", tiktok: { audience: "SELF_ONLY", allowComments: false } });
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
      [403, "feature_not_available", ProviderRejected, SocialErrorCode.notGiven],
      [400, "platform_not_supported", ProviderRejected, SocialErrorCode.notGiven],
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
    expect(await zernio(recordingLog(), fake).publish({ accountRef: "acc_1", channel: "facebook", text: "Test", picture: null, video: null, idempotencyKey: "test-post-1:1", reference: "test-post-1" })).toEqual(published);
    expect(fake.requests).toHaveLength(3);
  });

  it("ignores Zernio's test samples, and leaves a post too large to send for us to read", () => {
    const provider = new ZernioSocialProvider({ apiKey: API_KEY, log: recordingLog(), webhookSecret: TEST_SOCIAL_WEBHOOK_SECRET, now: () => SOCIAL_WEBHOOK_TEST_NOW, fetch: fakeZernio().fetch });
    const signed = (body: object) => signStandardWebhook(JSON.stringify(body), TEST_SOCIAL_WEBHOOK_SECRET, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW);
    expect(provider.readWebhook(signed({ type: "post.published", test: true, data: { object: wire(published) } })).kind).toBe("ignored");
    expect(provider.readWebhook(signed({ type: "post.failed", dataTruncated: true, data: { object: { id: "post_9", type: "post" } } }))).toEqual({ kind: "post", eventId: "evt_test_1", postRef: "post_9", post: null });
  });

describe("analytics", () => {
    const page = (data: unknown[], meta: object = {}) => () => new Response(JSON.stringify({ data, pagination: { nextCursor: null, hasMore: false }, meta }), { status: 200 });

    it("asks for an account's posts of the days given, with their content, and passes the cursor on", async () => {
      const fake = fakeZernio();
      const provider = zernio(recordingLog(), fake);
      const first = await provider.posts({ accountRef: "acc_1", from: "2026-01-01", to: "2026-01-31", cursor: null }).catch(() => null);
      expect(first).toBeNull();
      const accountRef = await connect(provider, "instagram");
      fake.requests.length = 0;
      const one = await provider.posts({ accountRef, from: "2026-01-01", to: "2026-01-31", cursor: null });
      await provider.posts({ accountRef, from: "2026-01-01", to: "2026-01-31", cursor: one.nextCursor });
      expect(fake.requests.map((request) => request.path)).toEqual([`/metrics/posts?accountId=${accountRef}&fromDate=2026-01-01&toDate=2026-01-31&include=post&limit=100`, `/metrics/posts?accountId=${accountRef}&fromDate=2026-01-01&toDate=2026-01-31&include=post&limit=100&cursor=10`]);
      expect(one.posts[0]).toMatchObject({ ref: `ext_${accountRef}_2026-01-31`, postRef: null, channelPostId: `pp_${accountRef}_2026-01-31`, kind: "picture", text: "Fake caption of 2026-01-31", pictureRef: "https://cdn.example.test/2026-01-31.jpg" });
      expect(one.posts[0]!.metrics).toEqual({ impressions: 130, reach: 100, views: 110, likes: 9, comments: 2, shares: 1, saves: 3, clicks: null });
      // A video: its watch time as given, its completion rate from a percentage to a share.
      expect(one.posts[1]).toMatchObject({ kind: "video", averageWatchSeconds: 12, completionRate: 0.4 });
    });

    it("says what a post is from its media, takes a video's cover and never the video, and leaves an ad out", async () => {
      const row = (over: object) => ({ postId: null, externalPostId: "ext_1", accountId: "acc_1", metrics: {}, ...over });
      const media = (mediaType: string | null, mediaItems: object[], thumbnailUrl: string | null = null) => ({ post: { content: null, thumbnailUrl, mediaType, mediaItems } });
      const rows = [
        row({ ...media("video", [{ type: "video", url: "https://cdn.example.test/v.mp4", thumbnail: "https://cdn.example.test/cover.jpg" }]) }),
        row({ ...media("video", [{ type: "video", url: "https://cdn.example.test/v.mp4", thumbnail: null }]) }),
        row({ ...media(null, [{ type: "image", url: "https://cdn.example.test/1.jpg", thumbnail: null }, { type: "image", url: "https://cdn.example.test/2.jpg", thumbnail: null }]) }),
        row({ ...media(null, []) }),
        row({ isAd: true }),
        row({ externalPostId: null }),
      ];
      const read = await zernio(recordingLog(), fakeZernio([page(rows)])).posts({ accountRef: "acc_1", from: "2026-01-01", to: "2026-01-31", cursor: null });
      expect(read.posts.map((post) => [post.kind, post.pictureRef])).toEqual([["video", "https://cdn.example.test/cover.jpg"], ["video", null], ["carousel", "https://cdn.example.test/1.jpg"], ["text", null]]);
    });

    it("reads a published post's numbers by its id, and only this account's publication of it", async () => {
      const fake = fakeZernio([page([{ postId: "post_1", externalPostId: "ext_9", accountId: "acc_1", metrics: { likes: 4 } }, { postId: "post_1", externalPostId: "ext_8", accountId: "acc_other", metrics: { likes: 7 } }])]);
      const read = await zernio(recordingLog(), fake).postsByRef({ accountRef: "acc_1", postRefs: ["post_1", "post_2"] });
      expect(fake.requests[0]!.path).toBe("/metrics/posts?postId=post_1%2Cpost_2&include=post");
      expect(read).toHaveLength(1);
      expect(read[0]).toMatchObject({ ref: "ext_9", postRef: "post_1", metrics: { likes: 4, reach: null } });
    });

    it("asks for a channel's days by when each interaction arrived, and puts them in order", async () => {
      const fake = fakeZernio();
      const days = await zernio(recordingLog(), fake).accountDays({ accountRef: "acc_1", from: "2026-01-01", to: "2026-01-03" });
      expect(fake.requests[0]!.path).toBe("/metrics/accounts?accountId=acc_1&fromDate=2026-01-01&toDate=2026-01-03&granularity=day&attribution=received&limit=100");
      expect(days.map((day) => [day.day, day.followers, day.posts])).toEqual([["2026-01-01", 1000, 0], ["2026-01-02", 1001, 1], ["2026-01-03", 1002, 0]]);
      expect(days[0]!.metrics).toMatchObject({ reach: 400, saves: null });
    });

    it("turns an audience given as counts, shares or percentages into shares, and leaves out kinds we do not show", async () => {
      const fake = fakeZernio();
      const provider = zernio(recordingLog(), fake);
      const audience = await provider.audience(await connect(provider, "instagram"));
      expect(fake.requests.at(-1)!.path).toContain("groupBy=demographic&breakdown=age%2Cgender%2Ccountry%2Ccity");
      expect(audience).toEqual([
        { kind: "age", segment: "18-24", share: 0.3 },
        { kind: "age", segment: "25-34", share: 0.7 },
        { kind: "gender", segment: "F", share: 0.6 },
        { kind: "gender", segment: "M", share: 0.4 },
        { kind: "country", segment: "EG", share: 1 },
        { kind: "city", segment: "Cairo", share: 1 },
      ]);
      const percent = fakeZernio([page([{ breakdown: "age", dimension: "18-24", metrics: { viewers: 42.5 } }, { breakdown: "country", dimension: "EG", metrics: { viewers: 0 } }], { units: { viewers: { unit: "percent", currency: null } } })]);
      expect(await zernio(recordingLog(), percent).audience("acc_1")).toEqual([{ kind: "age", segment: "18-24", share: 0.425 }]);
    });

    it("reads comments without their writers' pictures, with replies one level deep", async () => {
      const fake = fakeZernio();
      const read = await zernio(recordingLog(), fake).comments({ accountRef: "acc_1", channelPostId: "pp_1", cursor: null });
      expect(fake.requests[0]!.path).toBe("/comments?accountId=acc_1&postId=pp_1&view=summary&limit=50");
      expect(read.nextCursor).toBe("page-2");
      expect(read.comments[0]).toMatchObject({ id: "acc_1:pp_1:c1", author: "Fake Writer 1", fromOwner: false, text: "Fake comment 1", likes: 1, replyCount: 1 });
      expect(read.comments[0]!.replies).toHaveLength(1);
      expect(read.comments[0]!.replies[0]!.replies).toEqual([]);
    });

    it("fetches a picture from a public HTTPS address only, without our key and without following a redirect", async () => {
      const fake = fakeZernio();
      const provider = zernio(recordingLog(), fake);
      expect(await provider.picture("https://cdn.example.test/a.jpg")).toEqual(PNG_BYTES);
      expect(fake.requests[0]!.headers.authorization).toBeUndefined();
      expect(await provider.picture("https://cdn.example.test/gone.jpg")).toBeNull();

      fake.requests.length = 0;
      for (const address of ["http://cdn.example.test/a.jpg", "https://127.0.0.1/a.jpg", "https://10.1.2.3/a.jpg", "https://[::1]/a.jpg", "https://169.254.169.254/latest", "https://user:pass@cdn.example.test/a.jpg", "file:///etc/passwd", "not an address"]) expect(await provider.picture(address)).toBeNull();
      // A name that stands for a private address, alone or among public ones.
      for (const addresses of [["192.168.1.10"], [PUBLIC_ADDRESS, "10.0.0.5"], ["fd00::1"], ["::ffff:10.0.0.1"], []]) expect(await zernio(recordingLog(), fake, async () => addresses).picture("https://cdn.example.test/a.jpg")).toBeNull();
      expect(fake.requests).toHaveLength(0);
    });

    it("answers no picture for one over the size limit, whatever its header says", async () => {
      const large = Buffer.alloc(10 * 1024 * 1024 + 1, 1);
      const declared = fakeZernio([() => new Response(new Uint8Array(8), { status: 200, headers: { "content-length": String(large.length) } })]);
      expect(await zernio(recordingLog(), declared).picture("https://cdn.example.test/a.jpg")).toBeNull();
      const undeclared = fakeZernio([() => new Response(new ReadableStream({ start: (controller) => { controller.enqueue(new Uint8Array(large)); controller.close(); } }), { status: 200 })]);
      expect(await zernio(recordingLog(), undeclared).picture("https://cdn.example.test/a.jpg")).toBeNull();
    });

    it("reads numbers read again from an event too large to send, and a job's state", async () => {
      const provider = new ZernioSocialProvider({ apiKey: API_KEY, log: recordingLog(), webhookSecret: TEST_SOCIAL_WEBHOOK_SECRET, now: () => SOCIAL_WEBHOOK_TEST_NOW, fetch: fakeZernio().fetch });
      const signed = (body: object) => signStandardWebhook(JSON.stringify(body), TEST_SOCIAL_WEBHOOK_SECRET, "evt_test_1", SOCIAL_WEBHOOK_TEST_NOW);
      expect(provider.readWebhook(signed({ type: "analytics.synced", dataTruncated: true, data: { object: { id: "sync_1", type: "account_sync", accountId: "acc_7" } } }))).toEqual({ kind: "numbers_changed", eventId: "evt_test_1", accountRef: "acc_7" });
      const job = (status: string) => () => new Response(JSON.stringify({ id: "job_1", status }), { status: 200 });
      const states = [];
      const jobs = zernio(recordingLog(), fakeZernio([job("queued"), job("running"), job("succeeded"), job("failed")]));
      for (let index = 0; index < 4; index += 1) states.push(await jobs.postsImport("job_1"));
      expect(states).toEqual(["running", "running", "done", "failed"]);
    });
  });
});
