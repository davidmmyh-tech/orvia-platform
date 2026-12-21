/** What the social routes take and answer (docs/features/social-publishing.md, Routes). */
import { ApiProperty } from "@nestjs/swagger";
import { Equals, IsBoolean, IsString, MaxLength, MinLength } from "class-validator";
import { SOCIAL_CHANNELS, type SocialChannel } from "@/infra/providers/social/social.port";
import { PUBLISH_REASONS, PUBLISH_STATES, PUBLISHING_STUCK_MINUTES, type PublishReason, type PublishState } from "./channel-rules";

export const SOCIAL_ACCOUNT_STATES = ["connected", "reconnect_needed"] as const;
export type SocialAccountStateName = (typeof SOCIAL_ACCOUNT_STATES)[number];

/** Where connecting a channel stands. `none`: nothing was started, or it ended. */
export const SOCIAL_CONNECTION_STATES = ["none", "awaiting_sign_in", "awaiting_choice", "connected", "failed", "expired"] as const;
export type SocialConnectionStateName = (typeof SOCIAL_CONNECTION_STATES)[number];

export const SOCIAL_OPTION_KINDS = ["page", "profile", "organization"] as const;

export class TiktokChoicesDto {
  @ApiProperty({ description: "Who may see a post, in TikTok's own value.", example: "PUBLIC_TO_EVERYONE" })
  audience: string;

  @ApiProperty({ description: "Whether people may comment." })
  allowComments: boolean;
}

export class SocialAccountDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ enum: SOCIAL_ACCOUNT_STATES, enumName: "SocialAccountState", description: "`reconnect_needed`: the channel no longer accepts the sign-in; nothing goes out until it is connected again." })
  state: SocialAccountStateName;

  @ApiProperty({ type: String, nullable: true, description: "The account's handle on the channel.", example: "totehouse" })
  handle: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The account's or the Page's name.", example: "Tote House" })
  name: string | null;

  @ApiProperty({ type: TiktokChoicesDto, nullable: true, description: "TikTok only: what the person chose for every post. Null on TikTok: not chosen yet, and nothing goes out before." })
  tiktok: TiktokChoicesDto | null;

  @ApiProperty({ type: String, format: "date-time" })
  connectedAt: Date;
}

export class SocialAccountsDto {
  @ApiProperty({ description: "Publishing is on. False: nothing can be connected and nothing is sent; connected accounts stay and can still be disconnected." })
  open: boolean;

  @ApiProperty({ type: [SocialAccountDto], description: "The connected accounts, at most one per channel. A channel that is not here has none." })
  accounts: SocialAccountDto[];
}

export class SocialSignInDto {
  @ApiProperty({ description: "Where to send the person: the channel's own sign-in. They come back to the channels page.", example: "https://www.facebook.com/dialog/oauth?…" })
  signInUrl: string;
}

export class SocialOptionDto {
  @ApiProperty({ example: "1029384756" })
  id: string;

  @ApiProperty({ example: "Tote House" })
  name: string;

  @ApiProperty({ enum: SOCIAL_OPTION_KINDS, enumName: "SocialOptionKind" })
  kind: (typeof SOCIAL_OPTION_KINDS)[number];
}

export class SocialConnectionDto {
  @ApiProperty({ enum: SOCIAL_CONNECTION_STATES, enumName: "SocialConnectionState" })
  state: SocialConnectionStateName;

  @ApiProperty({ type: [SocialOptionDto], description: "With `awaiting_choice`: the places the sign-in reaches; one is chosen." })
  options: SocialOptionDto[];

  @ApiProperty({ type: SocialAccountDto, nullable: true, description: "With `connected`: the account." })
  account: SocialAccountDto | null;
}

export class ChooseSocialOptionDto {
  @ApiProperty({ description: "One of the connection's options.", example: "1029384756" })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  optionId: string;
}

export class TiktokOptionsDto {
  @ApiProperty({ type: [String], description: "Who may see a post, as this TikTok account allows it, in TikTok's own values.", example: ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"] })
  audiences: string[];
}

export class SetTiktokChoicesDto {
  @ApiProperty({ description: "One of the account's audiences.", example: "PUBLIC_TO_EVERYONE" })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  audience: string;

  @ApiProperty()
  @IsBoolean()
  allowComments: boolean;

  @ApiProperty({ description: "The person agrees that their posts go to TikTok under its terms. Must be true.", example: true })
  @Equals(true)
  agreed: boolean;
}

/** A post's way out, on every post the calendar reads. */
export class PostPublishDto {
  @ApiProperty({ enum: PUBLISH_STATES, enumName: "PostPublishState" })
  state: PublishState;

  @ApiProperty({ enum: PUBLISH_REASONS, enumName: "PostPublishReason", nullable: true, description: "`failed`, `missed`: why. `scheduled`: what stands in its way now, so it can be fixed before its time; null when nothing does, and while publishing is off." })
  reason: PublishReason | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  publishedAt: Date | null;

  @ApiProperty({ type: String, nullable: true, description: "Its address on the channel, when the channel gave one." })
  url: string | null;

  @ApiProperty({ description: "Still to go out, on a channel whose posts take links, from a workspace whose store is public: the store's tracked link goes out in its text (added, or in place of the store's address where the text has it)." })
  storeLink: boolean;
}

// ---- Staff ----

export class PostStateCountDto {
  @ApiProperty({ enum: PUBLISH_STATES, enumName: "PostPublishState" })
  state: PublishState;

  @ApiProperty({ example: 12 })
  posts: number;
}

export class PostReasonCountDto {
  @ApiProperty({ enum: PUBLISH_REASONS, enumName: "PostPublishReason" })
  reason: PublishReason;

  @ApiProperty({ example: 3 })
  posts: number;
}

export class ChannelAccountsDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ description: "Connected accounts on the channel.", example: 8 })
  accounts: number;

  @ApiProperty({ description: "Of them, how many must be connected again.", example: 1 })
  reconnectNeeded: number;
}

export class SocialPostDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  accountId: string;

  @ApiProperty({ format: "uuid" })
  workspaceId: string;

  @ApiProperty({ example: "Tote House" })
  workspaceName: string;

  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel", nullable: true })
  channel: SocialChannel | null;

  @ApiProperty({ enum: PUBLISH_STATES, enumName: "PostPublishState" })
  state: PublishState;

  @ApiProperty({ enum: PUBLISH_REASONS, enumName: "PostPublishReason", nullable: true })
  reason: PublishReason | null;

  @ApiProperty({ description: "Publishing longer than the stuck limit." })
  stuck: boolean;

  @ApiProperty({ type: String, format: "date-time" })
  scheduledAt: Date;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt: Date;
}

export class SocialNumbersDto {
  @ApiProperty({ description: "A provider is configured. False: nothing can be connected or sent, whatever the flag says." })
  providerConfigured: boolean;

  @ApiProperty({ type: [PostStateCountDto], description: "Posts in each state, in the states' order." })
  byState: PostStateCountDto[];

  @ApiProperty({ type: [PostReasonCountDto], description: "Failed and missed posts by reason, most first." })
  byReason: PostReasonCountDto[];

  @ApiProperty({ description: "Posts publishing longer than the stuck limit.", example: 0 })
  stuck: number;

  @ApiProperty({ example: PUBLISHING_STUCK_MINUTES })
  stuckMinutes: number;

  @ApiProperty({ type: [ChannelAccountsDto], description: "Connected accounts by channel." })
  byChannel: ChannelAccountsDto[];

  @ApiProperty({ type: [SocialPostDto], description: "The failed, missed and stuck posts, latest first, at most 100. Never a post's text." })
  attention: SocialPostDto[];
}
