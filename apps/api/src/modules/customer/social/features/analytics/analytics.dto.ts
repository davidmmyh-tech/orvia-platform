/** What the analytics routes take and answer (docs/features/social-analytics.md, Routes). Every number is worked out by the API; a number a channel does not give is null, never 0. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { CursorPageDto } from "@/common/responses/cursor-page";
import { SOCIAL_AUDIENCE_KINDS, SOCIAL_CHANNELS, SOCIAL_POST_KINDS, type SocialChannel } from "@/infra/providers/social/social.port";
import { ANALYTICS_PERIODS, type AnalyticsPeriod, HISTORY_STATES, type HistoryState, RATE_BASES, type RateBase, SOCIAL_ACCOUNT_STATES, type SocialAccountStateName, TILE_METRICS, type TileMetric } from "@/modules/core/social/social.module";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `not_connected`: the channel has no account. `not_read`: connected, and its audience has not been read yet. */
export const AUDIENCE_STATES = ["not_connected", "not_read", "given", "empty", "not_given"] as const;
/** `not_given`: the channel gives no comments for this post or this kind of account. */
export const COMMENTS_STATES = ["given", "not_given"] as const;
export const POST_SORTS = ["published", "reach", "impressions", "views", "engagements", "engagementRate", "likes", "comments", "shares", "saves", "clicks"] as const;
export type PostSort = (typeof POST_SORTS)[number];
export const SORT_ORDERS = ["desc", "asc"] as const;

// ---- What is asked ----

export class AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ enum: ANALYTICS_PERIODS, enumName: "AnalyticsPeriod", default: "30d", description: "The days up to today (UTC). Left out when `from` and `to` are given." })
  @IsOptional()
  @IsIn(ANALYTICS_PERIODS)
  period?: AnalyticsPeriod;

  @ApiPropertyOptional({ format: "date", description: "The first day of a range of the person's own (UTC), with `to`. At most 366 days.", example: "2026-01-01" })
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @ApiPropertyOptional({ format: "date", description: "The last day of the range, included.", example: "2026-01-31" })
  @IsOptional()
  @Matches(DAY)
  to?: string;

  @ApiPropertyOptional({ enum: SOCIAL_CHANNELS, enumName: "PostChannel", description: "One channel only. Left out: all of them." })
  @IsOptional()
  @IsIn(SOCIAL_CHANNELS)
  channel?: SocialChannel;
}

export class AnalyticsPatternsQueryDto extends AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ minimum: -840, maximum: 840, default: 0, description: "The person's time, in minutes ahead of UTC: the weekdays and hours of `times` are in it.", example: 120 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  utcOffsetMinutes?: number;
}

export class AnalyticsPostsQueryDto extends AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "Only the posts of this campaign." })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({ enum: POST_SORTS, enumName: "AnalyticsPostSort", default: "published" })
  @IsOptional()
  @IsIn(POST_SORTS)
  sort?: PostSort;

  @ApiPropertyOptional({ enum: SORT_ORDERS, enumName: "SortOrder", default: "desc", description: "A post without the number sorted by comes last either way." })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order?: (typeof SORT_ORDERS)[number];

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cursor?: string;
}

export class AnalyticsAudienceQueryDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  @IsIn(SOCIAL_CHANNELS)
  channel: SocialChannel;
}

export class AnalyticsCommentsQueryDto {
  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string;
}

// ---- What is answered ----

export class AnalyticsRangeDto {
  @ApiProperty({ format: "date", example: "2026-01-02" })
  from: string;

  @ApiProperty({ format: "date", description: "Included.", example: "2026-01-31" })
  to: string;

  @ApiProperty({ format: "date", description: "The first day of the period of the same length just before: what every `previous` is of.", example: "2025-12-03" })
  previousFrom: string;

  @ApiProperty({ format: "date", example: "2026-01-01" })
  previousTo: string;

  @ApiProperty({ description: "How many days the range holds.", example: 30 })
  days: number;
}

const count = (description: string, example: number) => ApiProperty({ type: Number, nullable: true, description: `${description} Null: the channel does not give it.`, example });

/** The numbers of one thing: a post, a day, a channel. */
export class NumbersDto {
  @count("Times it was shown.", 1840) impressions: number | null;
  @count("People who saw it.", 1210) reach: number | null;
  @count("Times a picture or video post was viewed.", 960) views: number | null;
  @count("Likes.", 84) likes: number | null;
  @count("Comments.", 12) comments: number | null;
  @count("Shares.", 7) shares: number | null;
  @count("Saves.", 15) saves: number | null;
  @count("Clicks on its link.", 31) clicks: number | null;
  @count("Likes + comments + shares + saves, of those the channel gives.", 118) engagements: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Engagements for each one of `rateBase`: 0.05 is 5%. Null when there is nothing to divide, or to divide by.", example: 0.0975 })
  engagementRate: number | null;

  @ApiProperty({ enum: RATE_BASES, enumName: "AnalyticsRateBase", nullable: true, description: "What the rate was divided by: reach; impressions where the channel gives no reach; views where it gives neither. `mixed`: a rate across channels that do not give the same one." })
  rateBase: RateBase | null;
}

export class AnalyticsTileDto {
  @ApiProperty({ enum: TILE_METRICS, enumName: "AnalyticsTileMetric", description: "`followers` is the count on the period's last day; `engagementRate` is a share (0.05 is 5%); the others are sums over the period." })
  metric: TileMetric;

  @ApiProperty({ type: Number, nullable: true, description: "Null: none of the channels gives it, or nothing was read for these days.", example: 1210 })
  value: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The same number over the period just before. Null when nothing was kept of it.", example: 980 })
  previous: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "`value - previous`.", example: 230 })
  difference: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "How far it moved from `previous`: 0.25 is a quarter more. Null when either is missing, or `previous` is 0.", example: 0.2347 })
  change: number | null;

  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel", isArray: true, description: "The channels `value` leaves out, because they do not give this number." })
  leftOut: SocialChannel[];
}

export class AnalyticsChannelDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ enum: SOCIAL_ACCOUNT_STATES, enumName: "SocialAccountState", description: "`reconnect_needed`: what was read stays, and no day is added until it is connected again." })
  state: SocialAccountStateName;

  @ApiProperty({ enum: HISTORY_STATES, enumName: "SocialHistoryState", description: "Where bringing in the channel's past stands. `waiting`, `importing`: under way, and what is there so far is answered. `failed`: it can be asked for again (`analytics_import`); the channel is read from now on all the same." })
  historyState: HistoryState;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When its numbers were last read. Null: not yet." })
  numbersReadAt: Date | null;

  @ApiProperty({ type: [AnalyticsTileDto], description: "This channel's numbers over the period, whatever `channel` was asked for." })
  tiles: AnalyticsTileDto[];
}

export class AnalyticsDayDto extends NumbersDto {
  @ApiProperty({ format: "date", example: "2026-01-14" })
  day: string;

  @ApiProperty({ type: Number, nullable: true, description: "Followers at the end of the day, of the channels asked for together; a channel's last known count stands in for a day it gave none.", example: 5120 })
  followers: number | null;

  @ApiProperty({ description: "Posts published that day.", example: 2 })
  posts: number;
}

export class FollowersPointDto {
  @ApiProperty({ format: "date", example: "2026-01-14" })
  day: string;

  @ApiProperty({ example: 2480 })
  followers: number;
}

export class ChannelFollowersDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ type: [FollowersPointDto], description: "The days of the period on which the channel gave a count, oldest first." })
  points: FollowersPointDto[];
}

export class AnalyticsReadingDto extends NumbersDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ type: String, format: "date-time", description: "When the channel was read." })
  at: Date;

  @ApiProperty({ type: Number, nullable: true, example: 2480 })
  followers: number | null;
}

export class AnalyticsPostDto extends NumbersDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ enum: SOCIAL_POST_KINDS, enumName: "ChannelPostKind", description: "A video is kept as its cover picture and its numbers; the video itself is on the channel (`url`)." })
  kind: (typeof SOCIAL_POST_KINDS)[number];

  @ApiProperty({ type: String, format: "date-time" })
  publishedAt: Date;

  @ApiProperty({ type: String, nullable: true, description: "The post's words.", example: "Our winter bags are back in stock." })
  text: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Its address on the channel.", example: "https://social.example.test/p/abc123" })
  url: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Its picture, a workspace file read through `files_content`: the one we published it with, or a copy of the channel's for a post made elsewhere. Null: it has none." })
  fileId: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Our post, when Orvistra published it. Null for a post made elsewhere." })
  postId: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The campaign of our post." })
  campaignId: string | null;

  @ApiProperty({ type: String, nullable: true, description: "That campaign's name.", example: "Sell the winter bags" })
  campaignTitle: string | null;

  @ApiProperty({ type: Number, nullable: true, description: "A video: how long people watched on average, in seconds.", example: 8.4 })
  averageWatchSeconds: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "A video: the share who watched to the end, 0 to 1.", example: 0.31 })
  completionRate: number | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When these numbers were read from the channel." })
  readAt: Date | null;
}

export class AnalyticsPostsPageDto extends CursorPageDto(AnalyticsPostDto) {
  @ApiProperty({ type: AnalyticsRangeDto })
  range: AnalyticsRangeDto;

  @ApiProperty({ description: "How many posts the period holds, on every page.", example: 42 })
  total: number;
}

export class AnalyticsOverviewDto {
  @ApiProperty({ type: AnalyticsRangeDto })
  range: AnalyticsRangeDto;

  @ApiProperty({ type: [AnalyticsChannelDto], description: "Every connected channel of the workspace, whatever `channel` was asked for. Empty: none is connected." })
  channels: AnalyticsChannelDto[];

  @ApiProperty({ type: [AnalyticsTileDto], description: "The channels asked for, together." })
  tiles: AnalyticsTileDto[];

  @ApiProperty({ type: [AnalyticsDayDto], description: "Every day of the range, oldest first, of the channels asked for together." })
  days: AnalyticsDayDto[];

  @ApiProperty({ type: [ChannelFollowersDto], description: "Followers over the range, a line per channel asked for." })
  followers: ChannelFollowersDto[];

  @ApiProperty({ type: [AnalyticsReadingDto], description: "When the range ends today: today's numbers each time a channel was read, oldest first. Empty otherwise." })
  readings: AnalyticsReadingDto[];

  @ApiProperty({ type: [AnalyticsPostDto], description: "The 5 posts published in the range with the highest engagement rate." })
  bestPosts: AnalyticsPostDto[];

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When `analytics_refresh` may next be asked. Null: now." })
  refreshAt: Date | null;
}

export class AnalyticsTimeCellDto {
  @ApiProperty({ minimum: 1, maximum: 7, description: "1 is Monday, 7 is Sunday.", example: 3 })
  weekday: number;

  @ApiProperty({ minimum: 0, maximum: 23, example: 18 })
  hour: number;

  @ApiProperty({ description: "Posts published in that hour.", example: 4 })
  posts: number;

  @ApiProperty({ type: Number, nullable: true, description: "The mean of their engagement rates.", example: 0.062 })
  engagementRate: number | null;
}

export class AnalyticsKindDto {
  @ApiProperty({ enum: SOCIAL_POST_KINDS, enumName: "ChannelPostKind" })
  kind: (typeof SOCIAL_POST_KINDS)[number];

  @ApiProperty({ example: 12 })
  posts: number;

  @ApiProperty({ type: Number, nullable: true, description: "The mean reach of its posts.", example: 1340 })
  averageReach: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The mean of their engagement rates.", example: 0.048 })
  engagementRate: number | null;
}

export class AnalyticsPatternsDto {
  @ApiProperty({ type: AnalyticsRangeDto })
  range: AnalyticsRangeDto;

  @ApiProperty({ description: "Posts published in the range, on the channels asked for.", example: 24 })
  posts: number;

  @ApiProperty({ description: "The fewest posts before `times` says anything.", example: 10 })
  timesMinPosts: number;

  @ApiProperty({ type: [AnalyticsTimeCellDto], description: "When posts do best: the weekdays and hours that hold a post. Empty while the range holds fewer than `timesMinPosts`." })
  times: AnalyticsTimeCellDto[];

  @ApiProperty({ type: [AnalyticsKindDto], description: "What kind of post does best: the kinds the range holds, most posts first." })
  kinds: AnalyticsKindDto[];
}

export class PostDayDto extends NumbersDto {
  @ApiProperty({ format: "date", description: "A day on which its numbers moved.", example: "2026-01-14" })
  day: string;
}

export class PostUsualDto {
  @ApiProperty({ description: "The channel's posts of the last 90 days it is compared with.", example: 31 })
  posts: number;

  @ApiProperty({ type: Number, nullable: true, description: "Their mean reach.", example: 1100 })
  reach: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Their mean engagements.", example: 96 })
  engagements: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The mean of their engagement rates.", example: 0.051 })
  engagementRate: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "How far this post's reach is from the mean: 0.2 is a fifth above, -0.2 a fifth below.", example: 0.1 })
  reachChange: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 0.23 })
  engagementsChange: number | null;

  @ApiProperty({ type: Number, nullable: true, example: -0.08 })
  engagementRateChange: number | null;
}

export class AnalyticsPostDetailDto {
  @ApiProperty({ type: AnalyticsPostDto })
  post: AnalyticsPostDto;

  @ApiProperty({ type: [PostDayDto], description: "How it grew: its numbers as they stood at the end of each day they moved on, since we started keeping it, oldest first." })
  days: PostDayDto[];

  @ApiProperty({ type: PostUsualDto, description: "How it stands against its channel's usual." })
  usual: PostUsualDto;
}

export class AnalyticsReplyDto {
  @ApiProperty({ example: "c_1029384756" })
  id: string;

  @ApiProperty({ type: String, nullable: true, description: "The name the channel shows for who wrote it.", example: "Test Person 1" })
  author: string | null;

  @ApiProperty({ description: "Written by the connected account itself." })
  fromOwner: boolean;

  @ApiProperty({ example: "Do you ship to Alexandria?" })
  text: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  at: Date | null;

  @ApiProperty({ type: Number, nullable: true, example: 3 })
  likes: number | null;
}

export class AnalyticsCommentDto extends AnalyticsReplyDto {
  @ApiProperty({ type: Number, nullable: true, description: "How many answers it has on the channel; `replies` may hold fewer.", example: 2 })
  replyCount: number | null;

  @ApiProperty({ type: [AnalyticsReplyDto], description: "Its answers, one level deep." })
  replies: AnalyticsReplyDto[];
}

export class AnalyticsCommentsDto extends CursorPageDto(AnalyticsCommentDto) {
  @ApiProperty({ enum: COMMENTS_STATES, enumName: "AnalyticsCommentsState" })
  state: (typeof COMMENTS_STATES)[number];
}

export class AudienceSegmentDto {
  @ApiProperty({ description: "The channel's own value: `25-34`, `female`, a country code, a city's name.", example: "25-34" })
  segment: string;

  @ApiProperty({ minimum: 0, maximum: 1, description: "Its share of the audience.", example: 0.34 })
  share: number;
}

export class AudienceKindDto {
  @ApiProperty({ enum: SOCIAL_AUDIENCE_KINDS, enumName: "AudienceKind" })
  kind: (typeof SOCIAL_AUDIENCE_KINDS)[number];

  @ApiProperty({ type: [AudienceSegmentDto], description: "Largest first. A channel names only its largest segments, so they may add up to less than 1." })
  segments: AudienceSegmentDto[];
}

export class AnalyticsAudienceDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ enum: AUDIENCE_STATES, enumName: "AnalyticsAudienceState", description: "`empty`: the channel has nothing to say yet (too few followers). `not_given`: it gives none for this kind of account." })
  state: (typeof AUDIENCE_STATES)[number];

  @ApiProperty({ type: String, format: "date", nullable: true, description: "The day of the reading answered: the latest that held anything. Null: none.", example: "2026-01-12" })
  readOn: string | null;

  @ApiProperty({ type: [AudienceKindDto], description: "The kinds the reading holds." })
  kinds: AudienceKindDto[];
}

export class CampaignNumbersDto extends NumbersDto {
  @ApiProperty({ format: "uuid" })
  campaignId: string;

  @ApiProperty({ example: "Sell the winter bags" })
  title: string;

  @ApiProperty({ description: "Posts on its calendar.", example: 9 })
  postsPlanned: number;

  @ApiProperty({ description: "Those that went out in the days counted.", example: 6 })
  postsPublished: number;
}

export class AnalyticsCampaignsDto {
  @ApiProperty({ type: AnalyticsRangeDto })
  range: AnalyticsRangeDto;

  @ApiProperty({ type: [CampaignNumbersDto], description: "The campaigns that have posts, newest first. Each one's numbers are the sum of its posts published in the range, as they stand now." })
  campaigns: CampaignNumbersDto[];
}

export class CampaignChannelDto extends NumbersDto {
  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ description: "Its published posts on the channel.", example: 3 })
  posts: number;
}

export class CampaignDayDto extends NumbersDto {
  @ApiProperty({ format: "date", example: "2026-01-14" })
  day: string;
}

export class AnalyticsCampaignDto {
  @ApiProperty({ type: CampaignNumbersDto, description: "The campaign over all its time." })
  campaign: CampaignNumbersDto;

  @ApiProperty({ type: [CampaignChannelDto] })
  channels: CampaignChannelDto[];

  @ApiProperty({ type: [CampaignDayDto], description: "Its posts' numbers together as they stood at the end of each day, from the first day one was read to today (the last 366 days at most), oldest first." })
  days: CampaignDayDto[];

  @ApiProperty({ type: [AnalyticsPostDto], description: "Its published posts, the highest engagement rate first." })
  posts: AnalyticsPostDto[];
}

export class AnalyticsRefreshDto {
  @ApiProperty({ type: String, format: "date-time", description: "When it may be asked again." })
  refreshAt: Date;
}
