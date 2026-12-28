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
  /** Its video is longer, or shorter, than the channel takes. */
  "video_too_long",
  "video_too_large",
  /** The video's shape or size is outside what the channel takes. */
  "video_shape",
  /** The channel takes no video, or did not take this one. */
  "video_not_taken",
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
  /** What a video must be to go out as the post. Null: the channel takes no video. */
  video: VideoRule | null;
}

export interface VideoRule {
  maxBytes: number;
  minSeconds: number;
  maxSeconds: number;
  /** Width over height the channel takes, both ends included. Absent: any. */
  ratio?: { min: number; max: number };
  /** The smallest and the largest video, in pixels. Absent: any. */
  minSize?: { width: number; height: number };
  maxSize?: { width: number; height: number };
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

/**
 * From the platforms' rules as the provider documents them (pictures and text read 2026-12-15).
 * Videos read 2026-12-25, from the provider's page for each platform (docs.zernio.com/platforms/
 * <platform>/media) and, for Instagram's shape, Meta's own reference for a Reel (developers.facebook.com,
 * instagram-platform, ig-user/media: "between 0.01:1 and 10:1", at most 1920 pixels across).
 */
export const CHANNEL_RULES: Record<SocialChannel, ChannelRule> = {
  // A feed video: 1 second to 240 minutes, 4 GB, any shape.
  facebook: { textMax: 63_206, pictureRequired: false, pictureMaxBytes: 4 * MB, video: { maxBytes: 4 * GB, minSeconds: 1, maxSeconds: 240 * 60 } },
  // The feed takes 4:5 to 1.91:1. One video is a Reel: 3 seconds to 15 minutes, 300 MB.
  instagram: { textMax: 2200, pictureRequired: true, pictureMaxBytes: 8 * MB, ratio: { min: 0.8, max: 1.91 }, video: { maxBytes: 300 * MB, minSeconds: 3, maxSeconds: 15 * 60, ratio: { min: 0.01, max: 10 }, maxSize: { width: 1920, height: 1920 * 100 } } },
  // A photo post: its description. A video: 3 seconds to 10 minutes, 4 GB; each account's own longest video is asked when it is sent.
  tiktok: { textMax: 4000, pictureRequired: true, pictureMaxBytes: 20 * MB, video: { maxBytes: 4 * GB, minSeconds: 3, maxSeconds: 10 * 60 } },
  // A video: 3 seconds to 10 minutes (a company page takes 30; the shorter is kept for both), 5 GB, 1:2.4 to 2.4:1, 256 × 144 to 4096 × 2304.
  linkedin: { textMax: 3000, pictureRequired: false, pictureMaxBytes: 8 * MB, minSize: { width: 552, height: 276 }, video: { maxBytes: 5 * GB, minSeconds: 3, maxSeconds: 10 * 60, ratio: { min: 1 / 2.4, max: 2.4 }, minSize: { width: 256, height: 144 }, maxSize: { width: 4096, height: 2304 } } },
};

/** Whether a post on this channel can go out as a video. */
export const takesVideo = (channel: SocialChannel | null): boolean => channel !== null && CHANNEL_RULES[channel].video !== null;

/** A post is sent up to this late. Later, it is `missed` and waits for the person. */
export const LATE_MINUTES = 60;
/** Whether a post still to be sent is too late to go out by itself at `now`. */
export const isTooLate = (scheduledAt: Date, now: Date): boolean => scheduledAt.getTime() < now.getTime() - LATE_MINUTES * 60_000;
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

/** What is known of a post's video without reading it. */
export interface VideoFacts {
  width: number;
  height: number;
  durationMs: number;
  sizeBytes: number;
}

export interface PostFacts {
  channel: SocialChannel | null;
  text: string;
  /** Null: no picture, or its file is gone. */
  picture: PictureFacts | null;
  /** Null: no video, or its file is gone. With one the post is a video post, and its picture only the cover. */
  video: VideoFacts | null;
}

export interface AccountFacts {
  state: "connected" | "reconnect_needed";
  /** TikTok's choice of who may see a post. Null: not chosen. */
  tiktokAudience: string | null;
}

/** A blank left for a person in a post's words: "[link to the store]", "[price]". A post goes out as written, so one holds it back. */
export const hasBlank = (text: string): boolean => /\[[^\][\n]{2,80}\]/.test(text);

/** What stands in a video's way on a channel with this rule; null when nothing does. Too short is said as the wrong length, like too long. */
export function videoBlocker(rule: VideoRule | null, video: VideoFacts): PublishReason | null {
  if (!rule) return "video_not_taken";
  if (video.durationMs < rule.minSeconds * 1000 || video.durationMs > rule.maxSeconds * 1000) return "video_too_long";
  if (video.sizeBytes > rule.maxBytes) return "video_too_large";
  const { width, height } = video;
  const ratio = width / height;
  // A hundredth of slack: 720 × 1280 is 9:16 whatever the rounding.
  if (rule.ratio && (ratio < rule.ratio.min - 0.01 || ratio > rule.ratio.max + 0.01)) return "video_shape";
  if (rule.minSize && (width < rule.minSize.width || height < rule.minSize.height)) return "video_shape";
  if (rule.maxSize && (width > rule.maxSize.width || height > rule.maxSize.height)) return "video_shape";
  return null;
}

/**
 * What stands in the post's way, first things first; null when nothing does. A post with a video
 * is a video post: the video is what is checked, it stands in a picture's place where a channel
 * takes no post without one, and the picture, only its cover, stands in nothing's way.
 * `rules`: the channels' rules; only tests give others.
 */
export function blockerFor(post: PostFacts, account: AccountFacts | null, rules: Record<SocialChannel, ChannelRule> = CHANNEL_RULES): PublishReason | null {
  if (!post.channel) return "no_channel";
  if (!account) return "no_account";
  if (account.state === "reconnect_needed") return "reconnect_needed";
  if (post.channel === "tiktok" && !account.tiktokAudience) return "choices_needed";
  const rule = rules[post.channel];
  // Counted as the channels count: by character, not by byte.
  if (hasBlank(post.text)) return "fill_in_needed";
  if ([...post.text].length > rule.textMax) return "text_too_long";
  if (post.video) return videoBlocker(rule.video, post.video);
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
