import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable, type ProviderError } from "../../provider-error";
import {
  SOCIAL_CHANNELS,
  type SocialAccount,
  type SocialAccountOptions,
  type SocialChannel,
  type SocialConnection,
  type SocialConnectionState,
  SocialErrorCode,
  type SocialFailure,
  SocialOperation,
  type SocialOption,
  type SocialPost,
  type SocialPostRequest,
  type SocialProvider,
  type SocialWebhookEvent,
  type SocialWebhookRequest,
} from "../social.port";
import { parseSocialWebhookBody, verifyStandardWebhook } from "./standard-webhook";

export const ZERNIO_API_URL = "https://api.zernio.com/v2";
/** Zernio answers 413 to a whole request over 4.48 MB: a picture over this goes by a signed upload instead. */
const DIRECT_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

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

/** Error codes that mean the account must be connected again. */
const RECONNECT_CODES = new Set(["account_disconnected", "account_inactive", "account_restricted", "reconnect_required", "account_not_enabled_for_posting"]);

const isChannel = (value: unknown): value is SocialChannel => (SOCIAL_CHANNELS as readonly unknown[]).includes(value);
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const badResponse = () => new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });

/**
 * Zernio over its HTTP API, version 2 (docs/providers/zernio/README.md). The only file that talks
 * to Zernio. Posts are published at once, never scheduled there, each with an Idempotency-Key, so
 * a retry never posts twice. A picture is sent as bytes to Zernio's own storage: no address of our
 * files is ever given out.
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

  async publish(request: SocialPostRequest): Promise<SocialPost> {
    const picture = request.picture;
    const mediaItems = picture ? [{ type: "image", url: await this.upload(picture.bytes, picture.mimeType, `picture:${request.idempotencyKey}`) }] : [];
    // TikTok asks that the person chose who sees the post and agreed to post it: they did, when they connected the account.
    const platformOptions = request.channel === "tiktok" && request.tiktok ? { privacyLevel: request.tiktok.audience, allowComment: request.tiktok.allowComments, contentPreviewConfirmed: true, expressConsentGiven: true } : undefined;
    const json = {
      content: request.text,
      ...(mediaItems.length > 0 ? { mediaItems } : {}),
      platforms: [{ platform: request.channel, accountId: request.accountRef, ...(platformOptions ? { platformOptions } : {}) }],
      publishNow: true,
      metadata: { reference: request.reference },
    };
    return postOf(await this.request<ZernioPost>(SocialOperation.publish, "POST", "/posts", { json, headers: { "idempotency-key": request.idempotencyKey } }));
  }

  async post(postRef: string): Promise<SocialPost> {
    return postOf(await this.request<ZernioPost>(SocialOperation.post, "GET", `/posts/${encodeURIComponent(postRef)}`));
  }

  /**
   * Reads Zernio's webhooks (payload version 2): a post that was published or failed, and an
   * account that lost its connection. Samples sent from Zernio's test button, and every other
   * event, are `ignored`.
   */
  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent {
    const eventId = verifyStandardWebhook(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseSocialWebhookBody(request.rawBody) as { type?: unknown; test?: unknown; data?: { object?: (ZernioPost & { id?: unknown }) | null } } | null;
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

function errorFor(status: number, body: ZernioErrorBody): ProviderError {
  const vendorCode = typeof body.error?.code === "string" ? body.error.code : undefined;
  const options = { vendorCode };
  const code = (vendorCode ?? "").toLowerCase();
  if (status === 401) return new ProviderRejected(ProviderErrorCode.authFailed, options);
  if (status === 402) return new ProviderRejected(SocialErrorCode.planRefused, options);
  if (status === 404) return new ProviderRejected(SocialErrorCode.notFound, options);
  if (RECONNECT_CODES.has(code)) return new ProviderRejected(SocialErrorCode.reconnectNeeded, options);
  if (status === 409 && code === "duplicate_content") return new ProviderRejected(SocialErrorCode.duplicate, options);
  // The same idempotency key is still being handled by an earlier attempt.
  if (status === 409 && code === "idempotency_conflict") return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}409`, options);
  if (status === 403) return new ProviderRejected(code.includes("limit") ? SocialErrorCode.planRefused : ProviderErrorCode.authFailed, options);
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, options);
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, options);
  if (status >= 400) return new ProviderRejected(ProviderErrorCode.invalidRequest, options);
  return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { ...options, retryable: false });
}
