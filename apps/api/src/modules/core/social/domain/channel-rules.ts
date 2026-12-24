/**
 * What each channel accepts, and what stands in a post's way (docs/features/social-publishing.md,
 * What each channel accepts). One set of rules: the calendar shows a post's problem before its
 * time from them, and the publisher checks them again when it sends. Pure.
 */
import type { PostPublishState as StoredPublishState } from "@/generated/prisma/client";
import type { SocialChannel, SocialFailure } from "@/infra/providers/social/social.port";
import { trackedUrl } from "@orvistra/templates";
import { type StoreLink, trackAddresses } from "./post-link-rules";

/**
 * Where a post stands on its way out. The database keeps the same list as an enum, and these
 * lines fail to compile when one has a state the other lacks.
 */
export const PUBLISH_STATES = ["scheduled", "publishing", "published", "failed", "missed"] as const satisfies readonly StoredPublishState[];
export type PublishState = (typeof PUBLISH_STATES)[number];
const everyStoredState: readonly PublishState[] = [] as StoredPublishState[];
void everyStoredState;

/** Why a post did not go out, or will not. The apps turn each into its text. */
export const PUBLISH_REASONS = [
  /** The post names no channel. */
  "no_channel",
  /** Its channel has no connected account. */
  "no_account",
  /** TikTok: the person has not yet chosen who may see their posts. */
  "choices_needed",
  /** The account lost its sign-in. */
  "reconnect_needed",
  "text_too_long",
  /** Its words still hold a blank to fill in, such as "[link]". */
  "fill_in_needed",
  /** The channel takes no post without a picture. */
  "picture_needed",
  /** The picture's shape or size is outside what the channel takes. */
  "picture_shape",
  /** The same content already went to this account. */
  "duplicate",
  "channel_refused",
  /** The channel's own limit of posts was reached. */
  "channel_limit",
  /** The provider or the channel could not be reached, after every try. */
  "service_down",
  /** Its time passed more than LATE_MINUTES ago before it could go out. */
  "missed",
  /** The account has no paying plan that includes marketing: nothing goes live (billing/free-account.md). */
  "plan_required",
] as const;
export type PublishReason = (typeof PUBLISH_REASONS)[number];

export interface ChannelRule {
  /** The longest text, in characters. */
  textMax: number;
  pictureRequired: boolean;
  pictureMaxBytes: number;
  /** Width over height the channel takes, both ends included. Absent: any. */
  ratio?: { min: number; max: number };
  /** The smallest picture. Absent: any. */
  minSize?: { width: number; height: number };
}

const MB = 1024 * 1024;

/** From the platforms' rules as the provider documents them (read 2026-12-15). */
export const CHANNEL_RULES: Record<SocialChannel, ChannelRule> = {
  facebook: { textMax: 63_206, pictureRequired: false, pictureMaxBytes: 4 * MB },
  // The feed takes 4:5 to 1.91:1.
  instagram: { textMax: 2200, pictureRequired: true, pictureMaxBytes: 8 * MB, ratio: { min: 0.8, max: 1.91 } },
  // A photo post: its description.
  tiktok: { textMax: 4000, pictureRequired: true, pictureMaxBytes: 20 * MB },
  linkedin: { textMax: 3000, pictureRequired: false, pictureMaxBytes: 8 * MB, minSize: { width: 552, height: 276 } },
};

/** A post is sent up to this late. Later, it is `missed` and waits for the person. */
export const LATE_MINUTES = 60;
/** Tries of one send when the provider cannot be reached. */
export const SEND_ATTEMPTS = 3;
/** The wait before the second and the third try, in minutes. */
export const RETRY_AFTER_MINUTES = [2, 5] as const;
/** A post still publishing after this is asked about. */
export const CHECK_AFTER_MINUTES = 3;
/** A send that never got the provider's answer (the worker stopped) is tried again after this. */
export const LOST_SEND_MINUTES = 10;
/** Staff see a post publishing longer than this as stuck. */
export const PUBLISHING_STUCK_MINUTES = 15;

/** The channels where a link in a post's text can be opened. On the others it goes in the account's bio. */
const TEXT_LINK_CHANNELS: readonly SocialChannel[] = ["facebook", "linkedin"];
export const takesStoreLink = (channel: SocialChannel | null): boolean => channel !== null && TEXT_LINK_CHANNELS.includes(channel);

const paragraphs = (...parts: string[]): string => parts.filter((part) => part !== "").join("\n\n");

/**
 * The text as it goes out: the caption, then the call to action, then the hashtags with their #.
 * With the workspace's store (docs/features/commerce/tracked-links.md): the store's addresses the
 * text already has are made tracked ones; with none, its link is added before the hashtags.
 */
export function postText(post: { caption: string; callToAction: string | null; hashtags: readonly string[] }, store: StoreLink | null = null): string {
  const words = paragraphs(post.caption.trim(), post.callToAction?.trim() ?? "");
  const body = store ? (trackAddresses(words, store) ?? paragraphs(words, trackedUrl(store.address, store.code))) : words;
  return paragraphs(body, post.hashtags.map((tag) => `#${tag}`).join(" "));
}

/** What is known of a post's picture without reading it. */
export interface PictureFacts {
  width: number | null;
  height: number | null;
}

export interface PostFacts {
  channel: SocialChannel | null;
  text: string;
  /** Null: no picture, or its file is gone. */
  picture: PictureFacts | null;
}

export interface AccountFacts {
  state: "connected" | "reconnect_needed";
  /** TikTok's choice of who may see a post. Null: not chosen. */
  tiktokAudience: string | null;
}

/** A blank left for a person in a post's words: "[link to the store]", "[price]". A post goes out as written, so one holds it back. */
export const hasBlank = (text: string): boolean => /\[[^\][\n]{2,80}\]/.test(text);

/** What stands in the post's way, first things first; null when nothing does. */
export function blockerFor(post: PostFacts, account: AccountFacts | null): PublishReason | null {
  if (!post.channel) return "no_channel";
  if (!account) return "no_account";
  if (account.state === "reconnect_needed") return "reconnect_needed";
  if (post.channel === "tiktok" && !account.tiktokAudience) return "choices_needed";
  const rule = CHANNEL_RULES[post.channel];
  // Counted as the channels count: by character, not by byte.
  if (hasBlank(post.text)) return "fill_in_needed";
  if ([...post.text].length > rule.textMax) return "text_too_long";
  if (!post.picture) return rule.pictureRequired ? "picture_needed" : null;
  const { width, height } = post.picture;
  if (!width || !height) return null;
  const ratio = width / height;
  // A hundredth of slack: 1080 × 1350 is 4:5 whatever the rounding.
  if (rule.ratio && (ratio < rule.ratio.min - 0.01 || ratio > rule.ratio.max + 0.01)) return "picture_shape";
  if (rule.minSize && (width < rule.minSize.width || height < rule.minSize.height)) return "picture_shape";
  return null;
}

/** The post's reason for what the provider said went wrong. */
export function reasonForFailure(failure: SocialFailure | null): PublishReason {
  switch (failure) {
    case "reconnect_needed":
      return "reconnect_needed";
    case "channel_limit":
      return "channel_limit";
    case "channel_down":
      return "service_down";
    default:
      return "channel_refused";
  }
}
