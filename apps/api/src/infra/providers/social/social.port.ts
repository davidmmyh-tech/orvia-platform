/**
 * The social capability (docs/features/social-publishing.md): connecting a workspace's social
 * accounts and publishing a post to one of them. One port, adapters chosen by config
 * (`SOCIAL_PROVIDER`), so switching provider is a setting. Modules inject SOCIAL_PROVIDER and never
 * import an adapter. The provider only ever publishes at once: when a post goes out is ours to
 * decide (the worker holds it until its time), so no adapter uses a provider's scheduler.
 */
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
}

export interface SocialPostRequest {
  accountRef: string;
  channel: SocialChannel;
  /** The whole text as the channel shows it. Never logged. */
  text: string;
  picture: SocialPicture | null;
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

/** A request as it arrived: the raw body (never parsed JSON) and the headers, lower-cased. */
export interface SocialWebhookRequest {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

export type SocialWebhookEvent =
  /** A post was published or failed. `post` null: the event did not carry it, read it with `post(postRef)`. */
  | { kind: "post"; eventId: string; postRef: string; post: SocialPost | null }
  | { kind: "account_disconnected"; eventId: string; accountRef: string }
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
  /** Checks the signature and reads the event. Throws ProviderRejected (`social_webhook_refused`) otherwise. */
  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent;
}

/** The provider in use, or null when it is `disabled`. */
export type SocialSlot = SocialProvider | null;
