/**
 * The social capability (docs/features/social-publishing.md): connecting a workspace's social
 * accounts and publishing a post to one of them; and reading how they do
 * (docs/features/social-analytics.md): a channel's days, its posts with their numbers, its
 * audience and a post's comments. One port, adapters chosen by config
 * (`SOCIAL_PROVIDER`), so switching provider is a setting. Modules inject SOCIAL_PROVIDER and never
 * import an adapter. The provider only ever publishes at once: when a post goes out is ours to
 * decide (the worker holds it until its time), so no adapter uses a provider's scheduler.
 */
import type { Readable } from "node:stream";

export const SOCIAL_PROVIDER = Symbol("SOCIAL_PROVIDER");

/** `disabled`: no provider; connecting and publishing are refused. */
export const SOCIAL_ADAPTER_NAMES = ["zernio", "simulated", "disabled"] as const;
/** The real provider used when only the key is configured. */
export const SOCIAL_DEFAULT_PROVIDER = SOCIAL_ADAPTER_NAMES[0];
export type SocialAdapterName = (typeof SOCIAL_ADAPTER_NAMES)[number];

/** The channels a provider must serve. The same ids as a post's channel. */
export const SOCIAL_CHANNELS = ["instagram", "facebook", "tiktok", "linkedin"] as const;
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number];

export const SocialOperation = {
  group: "social.group",
  connect: "social.connect",
  connection: "social.connection",
  choose: "social.choose",
  account: "social.account",
  disconnect: "social.disconnect",
  options: "social.options",
  upload: "social.upload",
  publish: "social.publish",
  post: "social.post",
  importPosts: "social.import_posts",
  postsImport: "social.posts_import",
  posts: "social.posts",
  postsByRef: "social.posts_by_ref",
  accountDays: "social.account_days",
  audience: "social.audience",
  comments: "social.comments",
  picture: "social.picture",
} as const;

export const SocialErrorCode = {
  /** The connection, account or post is not at the provider (any more). */
  notFound: "social_not_found",
  /** The same text and picture already went to this account. */
  duplicate: "social_duplicate",
  /** The account lost its sign-in: the person must connect it again. */
  reconnectNeeded: "social_reconnect_needed",
  /** The provider's plan or billing refuses the call. Ours to fix, not the person's. */
  planRefused: "social_plan_refused",
  /** A webhook that is not signed with our secret, is too old, or cannot be read. */
  webhookRefused: "social_webhook_refused",
  /** The channel does not give this for this account (an audience for a personal profile, a list of past posts). Not a failure: there is nothing to read. */
  notGiven: "social_not_given",
  /** The provider or the channel does not take this post's video (unreadable, or outside what the account may post). Sending the same video again would not help. */
  videoRefused: "social_video_refused",
} as const;

/** Why a post did not go out, in our words. The publisher turns each into a post's reason. */
export const SOCIAL_FAILURES = ["reconnect_needed", "content_refused", "channel_refused", "channel_limit", "channel_down", "unknown"] as const;
export type SocialFailure = (typeof SOCIAL_FAILURES)[number];

/** What one sign-in can connect: a Facebook Page, a LinkedIn profile or company page. */
export interface SocialOption {
  id: string;
  /** Personal data: never logged. */
  name: string;
  kind: "page" | "profile" | "organization";
}

export type SocialConnectionState =
  /** The person has not finished the platform's sign-in. */
  | "awaiting_sign_in"
  /** Signed in, and one of `options` must be chosen. */
  | "awaiting_choice"
  | "connected"
  | "failed"
  | "expired";

export interface SocialConnection {
  ref: string;
  state: SocialConnectionState;
  /** Where to send the person. Only in the answer that starts the connection. */
  signInUrl: string | null;
  options: SocialOption[];
  /** The account this connected, once `connected`. */
  accountRef: string | null;
}

export interface SocialAccount {
  ref: string;
  channel: SocialChannel;
  /** Personal data: never logged. */
  handle: string | null;
  name: string | null;
  state: "connected" | "reconnect_needed";
}

/** What TikTok lets this account choose for a post. Empty lists for the other channels. */
export interface SocialAccountOptions {
  /** Who may see a post, in the channel's own values, widest first as the channel gives them. */
  audiences: string[];
}

export interface SocialPicture {
  bytes: Buffer;
  mimeType: "image/png" | "image/jpeg";
  /** Made by a model: said to the channels that ask to be told. Of a video's cover it says nothing: the video's own counts. */
  generated: boolean;
}

/**
 * A post's video. Never held in memory whole: `open` answers its bytes as a stream, from the
 * start, and is called again for each try of an upload (a stream is read once). The provider is
 * told the size before the first byte, so one too large is refused without being read.
 */
export interface SocialVideo {
  open(): Promise<Readable>;
  sizeBytes: number;
  mimeType: "video/mp4";
  durationMs: number;
  width: number;
  height: number;
  /** Made by a model: said to the channels that ask to be told. */
  generated: boolean;
}

export interface SocialPostRequest {
  accountRef: string;
  channel: SocialChannel;
  /** The whole text as the channel shows it. Never logged. */
  text: string;
  /** With a video: the video's cover, on the channels that take one (SOCIAL_COVER_CHANNELS); left out on the others. */
  picture: SocialPicture | null;
  /** With one, the post is a video post: the video goes out, not the picture. */
  video: SocialVideo | null;
  /** One per attempt of one post: the same key never posts twice. */
  idempotencyKey: string;
  /** Our own id for the post, echoed back in the provider's events. Never a person's name. */
  reference: string;
  /** TikTok only: the choices its account was connected with. */
  tiktok?: { audience: string; allowComments: boolean };
}

export interface SocialPost {
  /** The post's id at the provider. */
  ref: string;
  state: "published" | "publishing" | "failed";
  /** Its address on the channel, when the channel gives one. */
  url: string | null;
  failure: SocialFailure | null;
  /** Our own id for it, when the provider echoed it. */
  reference: string | null;
}

// ---- Analytics (docs/features/social-analytics.md) ----

/** A day in UTC, `YYYY-MM-DD`. */
export type SocialDay = string;

/** What is counted of a post, or of a channel's day. */
export const SOCIAL_METRICS = ["impressions", "reach", "views", "likes", "comments", "shares", "saves", "clicks"] as const;
export type SocialMetric = (typeof SOCIAL_METRICS)[number];
/** Null: the channel does not give this number, or has not yet. Never 0 in its place. */
export type SocialMetrics = Record<SocialMetric, number | null>;

export const SOCIAL_POST_KINDS = ["picture", "video", "carousel", "text"] as const;
export type SocialPostKind = (typeof SOCIAL_POST_KINDS)[number];

/** A post as it stands on its channel, with its numbers since it went out. */
export interface SocialChannelPost {
  /** The provider's id for it. */
  ref: string;
  /** The provider's id of the post we published through it (a SocialPost's `ref`). Null for a post made elsewhere. */
  postRef: string | null;
  /** The channel's own id for it, when the channel gives one: what its comments are read by. */
  channelPostId: string | null;
  url: string | null;
  /** Null when the provider does not say. */
  publishedAt: Date | null;
  /** Never logged. */
  text: string | null;
  kind: SocialPostKind;
  /** What `picture()` reads its picture by (a video's cover). Opaque: never shown, never stored as an address. Null for none. */
  pictureRef: string | null;
  metrics: SocialMetrics;
  /** A video: how long people watched, in seconds, and the share who watched to the end (0 to 1). */
  averageWatchSeconds: number | null;
  completionRate: number | null;
  /** When the provider last read these numbers from the channel. Null: not read yet. */
  readAt: Date | null;
}

/** One day of a channel: its followers at the end of it, what it received that day, and the posts published. */
export interface SocialAccountDay {
  day: SocialDay;
  followers: number | null;
  metrics: SocialMetrics;
  posts: number | null;
}

export const SOCIAL_AUDIENCE_KINDS = ["age", "gender", "country", "city"] as const;
export type SocialAudienceKind = (typeof SOCIAL_AUDIENCE_KINDS)[number];

/** One part of a channel's audience. Shares of one kind add up to at most 1: a channel names only its largest segments. */
export interface SocialAudienceSegment {
  kind: SocialAudienceKind;
  /** The channel's own value: `25-34`, `female`, a country code, a city's name. */
  segment: string;
  /** 0 to 1. */
  share: number;
}

/** Another person's words under a post. Personal data: never logged, never stored. */
export interface SocialComment {
  id: string;
  /** The name the channel shows. */
  author: string | null;
  /** Written by the account itself. */
  fromOwner: boolean;
  text: string;
  at: Date | null;
  likes: number;
  /** How many replies it has; `replies` may hold fewer. */
  replyCount: number;
  /** One level only. */
  replies: SocialComment[];
}

/**
 * The channels where a video post shows the picture sent with it as its cover. On TikTok a cover
 * is put into the video itself as its first frame for most accounts, so none is sent there.
 */
export const SOCIAL_COVER_CHANNELS: readonly SocialChannel[] = ["instagram", "facebook", "linkedin"];

/** The longest stretch of days `accountDays` reads in one call. */
export const SOCIAL_DAYS_MAX = 92;
/** The most posts `postsByRef` reads in one call. */
export const SOCIAL_POSTS_BY_REF_MAX = 100;
/** The largest picture `picture()` answers. */
export const SOCIAL_PICTURE_MAX_BYTES = 10 * 1024 * 1024;

/** A request as it arrived: the raw body (never parsed JSON) and the headers, lower-cased. */
export interface SocialWebhookRequest {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

export type SocialWebhookEvent =
  /** A post was published or failed. `post` null: the event did not carry it, read it with `post(postRef)`. */
  | { kind: "post"; eventId: string; postRef: string; post: SocialPost | null }
  | { kind: "account_disconnected"; eventId: string; accountRef: string }
  /** The provider read an account's numbers again: its days and posts are worth reading. */
  | { kind: "numbers_changed"; eventId: string; accountRef: string }
  | { kind: "ignored"; eventId: string };

/**
 * Every call throws ProviderUnavailable (down, slow, rate limited) or ProviderRejected (the key,
 * the plan, an id the provider does not know, a duplicate, an account that must be connected again).
 * A post the channel refused after the provider took it is not an error: it is a SocialPost with
 * `state: "failed"`.
 */
export interface SocialProvider {
  /** For logs, for example `simulated`. */
  readonly name: string;
  /**
   * The provider's group for one workspace's accounts, made once: the same key always answers the
   * same group. `key` is our workspace id, never a name.
   */
  group(key: string): Promise<{ groupRef: string }>;
  /** Starts connecting a channel's account. The person is sent to `signInUrl` and comes back to `returnUrl` with the connection's ref added by the provider or by us. */
  connect(request: { groupRef: string; channel: SocialChannel; returnUrl: string }): Promise<SocialConnection>;
  /** Where a connection stands. */
  connection(connectionRef: string): Promise<SocialConnection>;
  /** Ends a connection that is `awaiting_choice`, with one of its options. */
  choose(connectionRef: string, optionId: string): Promise<SocialConnection>;
  account(accountRef: string): Promise<SocialAccount>;
  /** Removes the account at the provider. An account already gone is not an error. */
  disconnect(accountRef: string): Promise<void>;
  accountOptions(accountRef: string, channel: SocialChannel): Promise<SocialAccountOptions>;
  /** Publishes now. Safe to repeat with the same key. */
  publish(request: SocialPostRequest): Promise<SocialPost>;
  post(postRef: string): Promise<SocialPost>;
  /**
   * Asks the provider to fetch the account's past posts from its channel now, so `posts` holds
   * them. Safe to repeat with the same key. Throws ProviderRejected (`social_not_given`) when the
   * channel gives no list of past posts for this account.
   */
  importPosts(accountRef: string, key: string): Promise<{ importRef: string }>;
  /** Where that fetch stands. */
  postsImport(importRef: string): Promise<"running" | "done" | "failed">;
  /** The account's posts published from `from` to `to` (both included), newest first, a page at a time: ours and those made elsewhere. */
  posts(request: { accountRef: string; from: SocialDay; to: SocialDay; cursor: string | null }): Promise<{ posts: SocialChannelPost[]; nextCursor: string | null }>;
  /** Posts we published, by their `ref` (at most SOCIAL_POSTS_BY_REF_MAX), whatever their age. One the provider no longer has is left out. */
  postsByRef(request: { accountRef: string; postRefs: string[] }): Promise<SocialChannelPost[]>;
  /** The account's days from `from` to `to` (both included, at most SOCIAL_DAYS_MAX), oldest first. A day the provider has nothing for is left out. */
  accountDays(request: { accountRef: string; from: SocialDay; to: SocialDay }): Promise<SocialAccountDay[]>;
  /** Who follows the account, read from the channel now. Empty when the channel has nothing to say yet (too few followers). Throws ProviderRejected (`social_not_given`) when it never does for this kind of account. */
  audience(accountRef: string): Promise<SocialAudienceSegment[]>;
  /** A post's comments, read from the channel now, a page at a time, in the channel's order. Throws ProviderRejected (`social_not_given`) when the channel gives none for this account. */
  comments(request: { accountRef: string; channelPostId: string; cursor: string | null }): Promise<{ comments: SocialComment[]; nextCursor: string | null }>;
  /** A post's picture as the channel serves it, to be checked and stored by us. Null: the channel no longer serves it, or it is over SOCIAL_PICTURE_MAX_BYTES. */
  picture(pictureRef: string): Promise<Buffer | null>;
  /** Checks the signature and reads the event. Throws ProviderRejected (`social_webhook_refused`) otherwise. */
  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent;
}

/** The provider in use, or null when it is `disabled`. */
export type SocialSlot = SocialProvider | null;
