import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";
import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable, type ProviderError } from "../../provider-error";
import {
  SOCIAL_AUDIENCE_KINDS,
  SOCIAL_CHANNELS,
  SOCIAL_COVER_CHANNELS,
  SOCIAL_METRICS,
  SOCIAL_PICTURE_MAX_BYTES,
  type SocialAccount,
  type SocialAccountDay,
  type SocialAccountOptions,
  type SocialAudienceKind,
  type SocialAudienceSegment,
  type SocialChannel,
  type SocialChannelPost,
  type SocialComment,
  type SocialConnection,
  type SocialDay,
  type SocialMetrics,
  type SocialPostKind,
  type SocialConnectionState,
  SocialErrorCode,
  type SocialFailure,
  SocialOperation,
  type SocialOption,
  type SocialPost,
  type SocialPostRequest,
  type SocialProvider,
  type SocialVideo,
  type SocialWebhookEvent,
  type SocialWebhookRequest,
} from "../social.port";
import { parseSocialWebhookBody, verifyStandardWebhook } from "./standard-webhook";

export const ZERNIO_API_URL = "https://api.zernio.com/v2";
/** Zernio answers 413 to a whole request over 4.48 MB: a picture over this goes by a signed upload instead. */
const DIRECT_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
/** How long one try of putting a video at its signed address may take. */
const VIDEO_PUT_TIMEOUT_MS = 5 * 60_000;
/** Zernio's refusals of a post's media as it is (docs/providers/zernio/README.md): the same file again would be refused again. */
const MEDIA_REFUSED_CODES = new Set(["media_empty_or_corrupt", "payload_too_large"]);

export interface ZernioOptions {
  apiKey: string;
  /** The signing secret of the webhook registered at Zernio. Unset: every webhook is refused. */
  webhookSecret?: string;
  log: ProviderLog;
  /** Tests pass a fake Zernio; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
  now?: () => number;
  /** The addresses a host name stands for, checked before a picture is fetched from it. Tests pass a fake; everything else asks DNS. */
  resolve?: (host: string) => Promise<string[]>;
}

/** Zernio's error body on API v2: `{ error: { code, type, message } }`. Only `code` is used, and only to choose our own. */
interface ZernioErrorBody {
  error?: { code?: unknown };
}

interface ZernioConnection {
  id?: unknown;
  status?: unknown;
  authUrl?: unknown;
  accountIds?: unknown;
  options?: unknown;
}

interface ZernioLeg {
  status?: unknown;
  platformPostUrl?: unknown;
  error?: { category?: unknown } | null;
}

interface ZernioPost {
  id?: unknown;
  status?: unknown;
  platforms?: unknown;
  metadata?: { reference?: unknown } | null;
}

const CONNECTION_STATES: Record<string, SocialConnectionState> = {
  awaiting_authorization: "awaiting_sign_in",
  awaiting_selection: "awaiting_choice",
  connected: "connected",
  failed: "failed",
  expired: "expired",
};

/** What one sign-in can connect, in our kinds. Zernio's other kinds (boards, channels, numbers) belong to platforms we do not use. */
const OPTION_KINDS: Record<string, SocialOption["kind"]> = { page: "page", member: "profile", profile: "profile", organization: "organization" };

/** Zernio's reason a platform refused a post (`platforms[].error.category`), in our words. */
const FAILURES: Record<string, SocialFailure> = {
  auth_expired: "reconnect_needed",
  user_content: "content_refused",
  user_abuse: "channel_refused",
  account_issue: "channel_refused",
  platform_rejected: "channel_refused",
  platform_rate_limit: "channel_limit",
  quota_exhausted: "channel_limit",
  platform_error: "channel_down",
  system_error: "channel_down",
};

/** Zernio's states of a job, in ours. */
const JOB_STATES: Record<string, "running" | "done" | "failed"> = { queued: "running", running: "running", succeeded: "done", failed: "failed" };

/** Error codes that mean the channel does not give what was asked for this account. */
const NOT_GIVEN_CODES = new Set(["platform_not_supported", "feature_not_available"]);

/** Rows asked for per page: the most Zernio gives. */
const PAGE = 100;
const COMMENTS_PAGE = 50;
/** The most pages one read of an account's days follows: more would be a cursor that never ends. */
const MAX_PAGES = 10;

/** Addresses a picture is never fetched from: this machine, private networks and link-local ones. */
const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const) PRIVATE.addSubnet(net, bits, "ipv4");
// An IPv4 address written as IPv6 (`::ffff:10.0.0.1`) is checked against the IPv4 rules by BlockList itself.
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) PRIVATE.addSubnet(net, bits, "ipv6");

interface ZernioPage<T> {
  data?: T[];
  pagination?: { nextCursor?: unknown };
}

interface ZernioMetricRow {
  postId?: unknown;
  externalPostId?: unknown;
  accountId?: unknown;
  platformPostId?: unknown;
  platformPostUrl?: unknown;
  publishedAt?: unknown;
  lastSyncedAt?: unknown;
  isAd?: unknown;
  metrics?: Record<string, unknown> | null;
  post?: { content?: unknown; thumbnailUrl?: unknown; mediaType?: unknown; mediaItems?: unknown } | null;
}

interface ZernioComment {
  id?: unknown;
  message?: unknown;
  createdTime?: unknown;
  from?: { name?: unknown; username?: unknown; isOwner?: unknown } | null;
  likeCount?: unknown;
  replyCount?: unknown;
  replies?: unknown;
}

/** Error codes that mean the account must be connected again. */
const RECONNECT_CODES = new Set(["account_disconnected", "account_inactive", "account_restricted", "reconnect_required", "account_not_enabled_for_posting"]);

const isChannel = (value: unknown): value is SocialChannel => (SOCIAL_CHANNELS as readonly unknown[]).includes(value);
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const count = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const date = (value: unknown): Date | null => {
  const at = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(at) ? null : new Date(at);
};
const metricsOf = (found: Record<string, unknown> | null | undefined): SocialMetrics => Object.fromEntries(SOCIAL_METRICS.map((metric) => [metric, count(found?.[metric])])) as SocialMetrics;
const badResponse = () => new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });

/**
 * Zernio over its HTTP API, version 2 (docs/providers/zernio/README.md). The only file that talks
 * to Zernio. Posts are published at once, never scheduled there, each with an Idempotency-Key, so
 * a retry never posts twice. A picture is sent as bytes, and a video as a stream, to Zernio's own storage: no address of our
 * files is ever given out. Analytics (docs/features/social-analytics.md) reads what Zernio stored
 * of a channel: its posts and days; its audience and a post's comments are read live through it.
 */
export class ZernioSocialProvider implements SocialProvider {
  readonly name = "zernio";
  private readonly fetch: typeof fetch;

  constructor(private readonly options: ZernioOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  /** A profile named by our key and found again by it (`externalId`). Zernio refuses a create without an Idempotency-Key. */
  async group(key: string): Promise<{ groupRef: string }> {
    const find = async () => {
      const found = await this.request<{ data?: Array<{ id?: unknown }> }>(SocialOperation.group, "GET", `/profiles?externalId=${encodeURIComponent(key)}`);
      return text(found.data?.[0]?.id);
    };
    const existing = await find();
    if (existing) return { groupRef: existing };
    try {
      const made = await this.request<{ id?: unknown }>(SocialOperation.group, "POST", "/profiles", { json: { name: key, externalId: key }, headers: { "idempotency-key": `profile:${key}` } });
      const id = text(made.id);
      if (!id) throw badResponse();
      return { groupRef: id };
    } catch (error) {
      // Another copy of us made it between the two calls.
      const raced = error instanceof ProviderRejected && error.vendorCode?.includes("conflict") ? await find() : null;
      if (raced) return { groupRef: raced };
      throw error;
    }
  }

  async connect(request: { groupRef: string; channel: SocialChannel; returnUrl: string }): Promise<SocialConnection> {
    // Only the permission to post is asked for. The choice of a Page or company page is made on our own page (hostedSelection off).
    const json = { platform: request.channel, profileId: request.groupRef, redirectUrl: request.returnUrl, scopes: ["posting"], hostedSelection: false };
    return connectionOf(await this.request<ZernioConnection>(SocialOperation.connect, "POST", "/connections", { json }), true);
  }

  async connection(connectionRef: string): Promise<SocialConnection> {
    return connectionOf(await this.request<ZernioConnection>(SocialOperation.connection, "GET", `/connections/${encodeURIComponent(connectionRef)}`), false);
  }

  async choose(connectionRef: string, optionId: string): Promise<SocialConnection> {
    return connectionOf(await this.request<ZernioConnection>(SocialOperation.choose, "POST", `/connections/${encodeURIComponent(connectionRef)}/complete`, { json: { optionIds: [optionId] } }), false);
  }

  async account(accountRef: string): Promise<SocialAccount> {
    const found = await this.request<{ id?: unknown; platform?: unknown; username?: unknown; displayName?: unknown; isActive?: unknown; needsReconnection?: unknown }>(SocialOperation.account, "GET", `/accounts/${encodeURIComponent(accountRef)}`);
    if (!isChannel(found.platform)) throw badResponse();
    return { ref: accountRef, channel: found.platform, handle: text(found.username), name: text(found.displayName), state: found.needsReconnection === true || found.isActive === false ? "reconnect_needed" : "connected" };
  }

  async disconnect(accountRef: string): Promise<void> {
    try {
      await this.request(SocialOperation.disconnect, "DELETE", `/accounts/${encodeURIComponent(accountRef)}`);
    } catch (error) {
      if (!(error instanceof ProviderRejected && error.errorCode === SocialErrorCode.notFound)) throw error;
    }
  }

  async accountOptions(accountRef: string, channel: SocialChannel): Promise<SocialAccountOptions> {
    if (channel !== "tiktok") return { audiences: [] };
    const limits = await this.request<{ privacyLevels?: unknown }>(SocialOperation.options, "GET", `/accounts/${encodeURIComponent(accountRef)}/publishing-limits?mediaType=photo`);
    const levels = Array.isArray(limits.privacyLevels) ? limits.privacyLevels : [];
    return { audiences: levels.map((level: { value?: unknown }) => text(level?.value)).filter((value): value is string => value !== null) };
  }

  /**
   * One picture, or one video: Zernio decides what the post is from its media (a single video is
   * a Reel on Instagram, a feed video on Facebook, a video post on TikTok and LinkedIn). With a
   * video the picture is its cover where the channel shows one (SOCIAL_COVER_CHANNELS): on
   * Instagram as `platformOptions.thumbnailUrl`, on Facebook and LinkedIn as the media item's
   * `thumbnail`, which those two take as best effort. A picture or a video a model made is said to
   * be one to the channels Zernio has a field for: Instagram and Facebook for both, TikTok for a
   * video only (a photo post that says so is rejected on its Business app accounts). A cover's own
   * says nothing: with a video, the video's counts.
   */
  async publish(request: SocialPostRequest): Promise<SocialPost> {
    const { picture, video, channel } = request;
    if (video && channel === "tiktok") await this.assertTiktokTakes(request.accountRef, video, request.tiktok?.audience ?? null);
    const pictureUrl = picture && (!video || SOCIAL_COVER_CHANNELS.includes(channel)) ? await this.upload(picture.bytes, picture.mimeType, `picture:${request.idempotencyKey}`) : null;
    const mediaItems = video
      ? [{ type: "video", url: await this.uploadVideo(video, `video:${request.idempotencyKey}`), ...(pictureUrl && channel !== "instagram" ? { thumbnail: pictureUrl } : {}) }]
      : pictureUrl
        ? [{ type: "image", url: pictureUrl }]
        : [];
    const platformOptions = {
      // TikTok asks that the person chose who sees the post and agreed to post it: they did, when they connected the account.
      ...(channel === "tiktok" && request.tiktok ? { privacyLevel: request.tiktok.audience, allowComment: request.tiktok.allowComments, contentPreviewConfirmed: true, expressConsentGiven: true } : {}),
      // A toggle left out is sent as allowed, and nobody was asked about duets or stitches: off.
      ...(channel === "tiktok" && video ? { allowDuet: false, allowStitch: false, ...(video.generated ? { videoMadeWithAi: true } : {}) } : {}),
      ...(channel === "instagram" && video && pictureUrl ? { thumbnailUrl: pictureUrl } : {}),
      ...((channel === "instagram" || channel === "facebook") && (video ?? picture)?.generated ? { isAiGenerated: true } : {}),
    };
    const json = {
      content: request.text,
      ...(mediaItems.length > 0 ? { mediaItems } : {}),
      platforms: [{ platform: channel, accountId: request.accountRef, ...(Object.keys(platformOptions).length > 0 ? { platformOptions } : {}) }],
      publishNow: true,
      metadata: { reference: request.reference },
    };
    try {
      return postOf(await this.request<ZernioPost>(SocialOperation.publish, "POST", "/posts", { json, headers: { "idempotency-key": request.idempotencyKey } }));
    } catch (error) {
      throw video ? asVideoRefusal(error) : error;
    }
  }

  async post(postRef: string): Promise<SocialPost> {
    return postOf(await this.request<ZernioPost>(SocialOperation.post, "GET", `/posts/${encodeURIComponent(postRef)}`));
  }

  /** Asks Zernio to fetch the account's posts from its channel now. A LinkedIn personal profile has no list of posts: Zernio asks for one post's address instead, which is "not given" to us. */
  async importPosts(accountRef: string, key: string): Promise<{ importRef: string }> {
    try {
      const job = await this.request<{ id?: unknown }>(SocialOperation.importPosts, "POST", `/accounts/${encodeURIComponent(accountRef)}/external-posts/syncs`, { json: {}, headers: { "idempotency-key": `import:${key}` } });
      const id = text(job.id);
      if (!id) throw badResponse();
      return { importRef: id };
    } catch (error) {
      if (error instanceof ProviderRejected && error.vendorCode === "missing_required_field") throw new ProviderRejected(SocialErrorCode.notGiven, { vendorCode: error.vendorCode });
      throw error;
    }
  }

  async postsImport(importRef: string): Promise<"running" | "done" | "failed"> {
    const job = await this.request<{ status?: unknown }>(SocialOperation.postsImport, "GET", `/jobs/${encodeURIComponent(importRef)}`);
    const state = JOB_STATES[String(job.status)];
    if (!state) throw badResponse();
    return state;
  }

  async posts(request: { accountRef: string; from: SocialDay; to: SocialDay; cursor: string | null }): Promise<{ posts: SocialChannelPost[]; nextCursor: string | null }> {
    const query = new URLSearchParams({ accountId: request.accountRef, fromDate: request.from, toDate: request.to, include: "post", limit: String(PAGE) });
    if (request.cursor) query.set("cursor", request.cursor);
    const page = await this.request<ZernioPage<ZernioMetricRow>>(SocialOperation.posts, "GET", `/metrics/posts?${query.toString()}`);
    return { posts: rowsOf(page).flatMap(channelPostOf), nextCursor: text(page.pagination?.nextCursor) };
  }

  async postsByRef(request: { accountRef: string; postRefs: string[] }): Promise<SocialChannelPost[]> {
    if (request.postRefs.length === 0) return [];
    const query = new URLSearchParams({ postId: request.postRefs.join(","), include: "post" });
    const page = await this.request<ZernioPage<ZernioMetricRow>>(SocialOperation.postsByRef, "GET", `/metrics/posts?${query.toString()}`);
    // A post of Zernio's can have gone to several accounts: only this one's publication is ours.
    return rowsOf(page).filter((row) => row.accountId === request.accountRef).flatMap(channelPostOf);
  }

  /** Each interaction is counted on the day it arrived (`attribution=received`), which Zernio reads for at most 92 days at a time. */
  async accountDays(request: { accountRef: string; from: SocialDay; to: SocialDay }): Promise<SocialAccountDay[]> {
    const days: SocialAccountDay[] = [];
    let cursor: string | null = null;
    for (let pages = 0; pages < MAX_PAGES; pages += 1) {
      const query = new URLSearchParams({ accountId: request.accountRef, fromDate: request.from, toDate: request.to, granularity: "day", attribution: "received", limit: String(PAGE) });
      if (cursor) query.set("cursor", cursor);
      const page: ZernioPage<{ date?: unknown; metrics?: Record<string, unknown> | null }> = await this.request(SocialOperation.accountDays, "GET", `/metrics/accounts?${query.toString()}`);
      for (const row of rowsOf(page)) {
        const day = text(row.date)?.slice(0, 10);
        if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) days.push({ day, followers: count(row.metrics?.followers), metrics: metricsOf(row.metrics), posts: count(row.metrics?.postCount) });
      }
      cursor = text(page.pagination?.nextCursor);
      if (!cursor) break;
    }
    return days.sort((a, b) => a.day.localeCompare(b.day));
  }

  /**
   * The channel's audience by age, gender, country and city, read live. A channel answers each
   * segment as a count, a share or a percentage (`meta.units`): all become shares here.
   */
  async audience(accountRef: string): Promise<SocialAudienceSegment[]> {
    const query = new URLSearchParams({ accountId: accountRef, groupBy: "demographic", breakdown: SOCIAL_AUDIENCE_KINDS.join(",") });
    const found = await this.request<ZernioPage<{ breakdown?: unknown; dimension?: unknown; metrics?: Record<string, unknown> | null }> & { meta?: { units?: Record<string, { unit?: unknown }> } }>(SocialOperation.audience, "GET", `/metrics/insights?${query.toString()}`);
    const read = rowsOf(found).flatMap((row) => {
      const kind = String(row.breakdown) as SocialAudienceKind;
      const segment = text(row.dimension);
      const [metric, value] = Object.entries(row.metrics ?? {}).find((entry) => count(entry[1]) !== null) ?? [];
      return SOCIAL_AUDIENCE_KINDS.includes(kind) && segment && metric ? [{ kind, segment, value: value as number, unit: String(found.meta?.units?.[metric]?.unit ?? "count") }] : [];
    });
    return read
      .map(({ kind, segment, value, unit }) => {
        const total = read.filter((other) => other.kind === kind).reduce((sum, other) => sum + other.value, 0);
        const share = unit === "share" ? value : unit === "percent" ? value / 100 : total > 0 ? value / total : 0;
        return { kind, segment, share: Math.min(1, Math.max(0, share)) };
      })
      .filter((segment) => segment.share > 0);
  }

  /** A post's comments, read live through Zernio, without the writers' pictures (`view=summary`). */
  async comments(request: { accountRef: string; channelPostId: string; cursor: string | null }): Promise<{ comments: SocialComment[]; nextCursor: string | null }> {
    const query = new URLSearchParams({ accountId: request.accountRef, postId: request.channelPostId, view: "summary", limit: String(COMMENTS_PAGE) });
    if (request.cursor) query.set("cursor", request.cursor);
    const page = await this.request<ZernioPage<ZernioComment>>(SocialOperation.comments, "GET", `/comments?${query.toString()}`);
    return { comments: rowsOf(page).flatMap((comment) => commentOf(comment, true)), nextCursor: text(page.pagination?.nextCursor) };
  }

  /**
   * A post's picture, from the address Zernio gave for it (the channel's own servers). The address
   * is not ours and not Zernio's, so it is fetched with care: HTTPS only, never an address of this
   * machine or a private network, no redirect followed, our key not sent, and no more than
   * SOCIAL_PICTURE_MAX_BYTES read. What the bytes are is for the caller to check.
   */
  async picture(pictureRef: string): Promise<Buffer | null> {
    const url = URL.canParse(pictureRef) ? new URL(pictureRef) : null;
    if (!url || url.protocol !== "https:" || url.username !== "" || url.password !== "") return null;
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation: SocialOperation.picture, log, sleep, policy: { timeoutMs: 20_000, ...policy } }, async (signal) => {
      const addresses = isIP(host) ? [host] : await (this.options.resolve ?? resolveHost)(host);
      if (addresses.length === 0 || addresses.some((address) => PRIVATE.check(address, isIP(address) === 6 ? "ipv6" : "ipv4"))) return null;
      const res = await this.fetch(url, { redirect: "error", signal });
      if (res.status === 403 || res.status === 404 || res.status === 410) return null;
      if (!res.ok) throw errorFor(res.status, {});
      if (Number(res.headers.get("content-length") ?? 0) > SOCIAL_PICTURE_MAX_BYTES || !res.body) return null;
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.length;
        if (size > SOCIAL_PICTURE_MAX_BYTES) return null;
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    });
  }

  /**
   * Reads Zernio's webhooks (payload version 2): a post that was published or failed, an
   * account that lost its connection, and an account whose numbers were read again. Samples sent from Zernio's test button, and every other
   * event, are `ignored`.
   */
  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent {
    const eventId = verifyStandardWebhook(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseSocialWebhookBody(request.rawBody) as { type?: unknown; test?: unknown; data?: { object?: (ZernioPost & { id?: unknown; accountId?: unknown }) | null } } | null;
    const id = text(body?.data?.object?.id);
    if (!body || body.test === true || !id) return { kind: "ignored", eventId };
    switch (body.type) {
      case "post.published":
      case "post.failed":
      case "post.partial":
        // A post too large to send carries only its id: the caller reads it.
        return { kind: "post", eventId, postRef: id, post: Array.isArray(body.data?.object?.platforms) ? postOf(body.data.object) : null };
      case "account.disconnected":
        return { kind: "account_disconnected", eventId, accountRef: id };
      case "analytics.synced":
        return { kind: "numbers_changed", eventId, accountRef: text(body.data?.object?.accountId) ?? id };
      default:
        return { kind: "ignored", eventId };
    }
  }

  /**
   * Stores a picture at Zernio and answers the address Zernio gives the channel. Zernio takes the
   * bytes in the one call up to 4.48 MB for the whole request; a larger picture is put at the
   * address it answers, then confirmed. Every try of one send carries the same key, as Zernio requires.
   */
  private async upload(bytes: Buffer, mimeType: "image/png" | "image/jpeg", key: string): Promise<string> {
    const filename = mimeType === "image/png" ? "picture.png" : "picture.jpg";
    if (bytes.length <= DIRECT_UPLOAD_MAX_BYTES) {
      const stored = await this.request<{ url?: unknown }>(SocialOperation.upload, "POST", "/media/uploads", { bytes, headers: { "content-type": "application/octet-stream", "x-filename": filename, "idempotency-key": key } });
      const url = text(stored.url);
      if (!url) throw badResponse();
      return url;
    }
    const started = await this.request<{ id?: unknown; uploadUrl?: unknown }>(SocialOperation.upload, "POST", "/media/uploads", { json: { filename, contentType: mimeType, size: bytes.length }, headers: { "idempotency-key": key } });
    const id = text(started.id);
    const uploadUrl = text(started.uploadUrl);
    if (!id || !uploadUrl) throw badResponse();
    const { log, sleep, policy } = this.options;
    // The address is signed for this one file: our key is not sent to it.
    await callProvider({ provider: this.name, operation: SocialOperation.upload, log, sleep, policy: { timeoutMs: 60_000, ...policy } }, async (signal) => {
      const res = await this.fetch(uploadUrl, { method: "PUT", headers: { "content-type": mimeType }, body: new Uint8Array(bytes), signal });
      if (!res.ok) throw errorFor(res.status, {});
    });
    const stored = await this.request<{ url?: unknown }>(SocialOperation.upload, "POST", `/media/uploads/${encodeURIComponent(id)}/complete`);
    const url = text(stored.url);
    if (!url) throw badResponse();
    return url;
  }

  /**
   * What TikTok allows this account for a video, read now (its limits differ per account and from
   * a photo's): a video longer than its longest is refused here, and so is one whose audience the
   * account does not offer for a video, so a post never goes out to more people than were chosen.
   */
  private async assertTiktokTakes(accountRef: string, video: SocialVideo, audience: string | null): Promise<void> {
    const limits = await this.request<{ privacyLevels?: unknown; postingLimits?: { maxVideoDurationSec?: unknown } | null }>(SocialOperation.options, "GET", `/accounts/${encodeURIComponent(accountRef)}/publishing-limits?mediaType=video`);
    const longest = count(limits.postingLimits?.maxVideoDurationSec);
    const levels = (Array.isArray(limits.privacyLevels) ? limits.privacyLevels : []).map((level: { value?: unknown }) => text(level?.value));
    if ((longest !== null && video.durationMs > longest * 1000) || (audience !== null && !levels.includes(audience))) throw new ProviderRejected(SocialErrorCode.videoRefused, { provider: this.name, operation: SocialOperation.options });
  }

  /**
   * Stores a video at Zernio and answers the address Zernio gives the channel. Always by the
   * signed address, whatever its size: its bytes go from our storage to Zernio's as a stream, with
   * the length said first, and are never held in memory whole. A try that fails opens the video again.
   */
  private async uploadVideo(video: SocialVideo, key: string): Promise<string> {
    let started: { id?: unknown; uploadUrl?: unknown };
    try {
      started = await this.request<{ id?: unknown; uploadUrl?: unknown }>(SocialOperation.upload, "POST", "/media/uploads", { json: { filename: "video.mp4", contentType: video.mimeType, size: video.sizeBytes }, headers: { "idempotency-key": key } });
    } catch (error) {
      throw asVideoRefusal(error);
    }
    const id = text(started.id);
    const uploadUrl = text(started.uploadUrl);
    if (!id || !uploadUrl) throw badResponse();
    const { log, sleep, policy } = this.options;
    // The address is signed for this one file: our key is not sent to it.
    await callProvider({ provider: this.name, operation: SocialOperation.upload, log, sleep, policy: { timeoutMs: VIDEO_PUT_TIMEOUT_MS, ...policy } }, async (signal) => {
      const stream = await video.open();
      try {
        // `duplex` is what lets fetch send a body it has not read yet; the length makes it one plain upload, not a chunked one.
        const init = { method: "PUT", headers: { "content-type": video.mimeType, "content-length": String(video.sizeBytes) }, body: Readable.toWeb(stream), duplex: "half", signal };
        const res = await this.fetch(uploadUrl, init as unknown as RequestInit);
        if (!res.ok) throw errorFor(res.status, {});
      } finally {
        stream.destroy();
      }
    });
    try {
      const stored = await this.request<{ url?: unknown }>(SocialOperation.upload, "POST", `/media/uploads/${encodeURIComponent(id)}/complete`);
      const url = text(stored.url);
      if (!url) throw badResponse();
      return url;
    } catch (error) {
      throw asVideoRefusal(error);
    }
  }

  private request<T = unknown>(operation: string, method: string, path: string, body: { json?: unknown; bytes?: Buffer; headers?: Record<string, string> } = {}): Promise<T> {
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation, log, sleep, policy: { timeoutMs: 30_000, ...policy } }, async (signal) => {
      const res = await this.fetch(`${ZERNIO_API_URL}${path}`, {
        method,
        headers: { authorization: `Bearer ${this.options.apiKey}`, ...(body.json !== undefined ? { "content-type": "application/json" } : {}), ...body.headers },
        body: body.json !== undefined ? JSON.stringify(body.json) : body.bytes ? new Uint8Array(body.bytes) : undefined,
        signal,
      });
      if (!res.ok) throw errorFor(res.status, (await res.json().catch(() => ({}))) as ZernioErrorBody);
      const data = (await res.json().catch(() => null)) as T | null;
      if (data === null || typeof data !== "object") throw badResponse();
      return data;
    });
  }
}

function connectionOf(found: ZernioConnection, starting: boolean): SocialConnection {
  const ref = text(found.id);
  const state = CONNECTION_STATES[String(found.status)];
  if (!ref || !state) throw badResponse();
  const options = (Array.isArray(found.options) ? found.options : []).flatMap((option: { id?: unknown; name?: unknown; kind?: unknown }): SocialOption[] => {
    const id = text(option?.id);
    const kind = OPTION_KINDS[String(option?.kind)];
    return id && kind ? [{ id, name: text(option.name) ?? id, kind }] : [];
  });
  const accountRef = state === "connected" && Array.isArray(found.accountIds) ? text(found.accountIds[0]) : null;
  if (state === "connected" && !accountRef) throw badResponse();
  const signInUrl = starting ? text(found.authUrl) : null;
  if (state === "awaiting_sign_in" && starting && !signInUrl) throw badResponse();
  return { ref, state, signInUrl, options: state === "awaiting_choice" ? options : [], accountRef };
}

function postOf(found: ZernioPost): SocialPost {
  const ref = text(found.id);
  const leg = (Array.isArray(found.platforms) ? found.platforms[0] : undefined) as ZernioLeg | undefined;
  if (!ref || !leg) throw badResponse();
  const reference = text(found.metadata?.reference);
  if (leg.status === "published") return { ref, state: "published", url: text(leg.platformPostUrl), failure: null, reference };
  if (leg.status === "failed" || leg.status === "cancelled" || found.status === "failed") return { ref, state: "failed", url: null, failure: FAILURES[String(leg.error?.category)] ?? "unknown", reference };
  return { ref, state: "publishing", url: null, failure: null, reference };
}

const rowsOf = <T>(page: ZernioPage<T>): T[] => (Array.isArray(page.data) ? page.data.filter((row) => row !== null && typeof row === "object") : []);

async function resolveHost(host: string): Promise<string[]> {
  return (await dnsLookup(host, { all: true })).map((entry) => entry.address);
}

/** What a post is, from what Zernio says of its media. */
function kindOf(mediaType: string | null, items: number): SocialPostKind {
  const type = (mediaType ?? "").toLowerCase();
  if (items > 1 || type.includes("carousel") || type.includes("album")) return "carousel";
  if (type.includes("video") || type.includes("reel")) return "video";
  if (items === 1 || type.includes("image") || type.includes("photo")) return "picture";
  return "text";
}

/** One row of Zernio's post metrics. An ad is left out: its numbers hold paid delivery (social-analytics.md, Notes). */
function channelPostOf(row: ZernioMetricRow): SocialChannelPost[] {
  const postRef = text(row.postId);
  const ref = text(row.externalPostId) ?? postRef;
  if (!ref || row.isAd === true) return [];
  const items = (Array.isArray(row.post?.mediaItems) ? row.post.mediaItems : []) as Array<{ type?: unknown; url?: unknown; thumbnail?: unknown }>;
  const first = items[0];
  const kind = kindOf(text(row.post?.mediaType) ?? text(first?.type), items.length);
  // A video's own address is the video: only its cover is a picture.
  const pictureRef = text(row.post?.thumbnailUrl) ?? text(first?.thumbnail) ?? (kind === "video" ? null : text(first?.url));
  const completion = count(row.metrics?.completionRate);
  return [
    {
      ref,
      postRef,
      channelPostId: text(row.platformPostId),
      url: text(row.platformPostUrl),
      publishedAt: date(row.publishedAt),
      text: text(row.post?.content),
      kind,
      pictureRef,
      metrics: metricsOf(row.metrics),
      averageWatchSeconds: count(row.metrics?.averageWatchTime),
      // Zernio gives rates as percentages.
      completionRate: completion === null ? null : Math.min(1, Math.max(0, completion / 100)),
      readAt: date(row.lastSyncedAt),
    },
  ];
}

function commentOf(found: ZernioComment, withReplies: boolean): SocialComment[] {
  const id = text(found.id);
  if (!id) return [];
  const replies = withReplies && Array.isArray(found.replies) ? (found.replies as ZernioComment[]).flatMap((reply) => commentOf(reply, false)) : [];
  return [{ id, author: text(found.from?.name) ?? text(found.from?.username), fromOwner: found.from?.isOwner === true, text: text(found.message) ?? "", at: date(found.createdTime), likes: count(found.likeCount) ?? 0, replyCount: Math.max(count(found.replyCount) ?? 0, replies.length), replies }];
}

/** A refusal of a post's media, when the post is a video: the video is what was refused. Anything else is left as it is. */
function asVideoRefusal(error: unknown): unknown {
  if (!(error instanceof ProviderRejected) || error.errorCode !== ProviderErrorCode.invalidRequest || !MEDIA_REFUSED_CODES.has((error.vendorCode ?? "").toLowerCase())) return error;
  return new ProviderRejected(SocialErrorCode.videoRefused, { vendorCode: error.vendorCode, provider: error.provider, operation: error.operation, cause: error });
}

function errorFor(status: number, body: ZernioErrorBody): ProviderError {
  const vendorCode = typeof body.error?.code === "string" ? body.error.code : undefined;
  const options = { vendorCode };
  const code = (vendorCode ?? "").toLowerCase();
  if (status === 401) return new ProviderRejected(ProviderErrorCode.authFailed, options);
  if (status === 402) return new ProviderRejected(SocialErrorCode.planRefused, options);
  if (status === 404) return new ProviderRejected(SocialErrorCode.notFound, options);
  if (RECONNECT_CODES.has(code)) return new ProviderRejected(SocialErrorCode.reconnectNeeded, options);
  if (NOT_GIVEN_CODES.has(code)) return new ProviderRejected(SocialErrorCode.notGiven, options);
  if (status === 409 && code === "duplicate_content") return new ProviderRejected(SocialErrorCode.duplicate, options);
  // The same idempotency key is still being handled by an earlier attempt.
  if (status === 409 && code === "idempotency_conflict") return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}409`, options);
  if (status === 403) return new ProviderRejected(code.includes("limit") ? SocialErrorCode.planRefused : ProviderErrorCode.authFailed, options);
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, options);
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, options);
  if (status >= 400) return new ProviderRejected(ProviderErrorCode.invalidRequest, options);
  return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { ...options, retryable: false });
}
