/** What staff are answered about social analytics (docs/features/social-analytics.md, Admin monitoring and controls). Counts, ids, channels and states only. */
import { ApiProperty } from "@nestjs/swagger";
import { SOCIAL_CHANNELS, type SocialChannel } from "@/infra/providers/social/social.port";
import { HISTORY_STATES, type HistoryState } from "./analytics-rules";

/** A connected channel not read for this long is counted as late: the sweep reads each several times a day. */
export const NOT_READ_HOURS = 24;

export class HistoryStateCountDto {
  @ApiProperty({ enum: HISTORY_STATES, enumName: "SocialHistoryState" })
  state: HistoryState;

  @ApiProperty({ example: 4 })
  accounts: number;
}

export class FailedHistoryDto {
  @ApiProperty({ format: "uuid", description: "The channel account whose history failed." })
  socialAccountId: string;

  @ApiProperty({ format: "uuid", description: "The customer account that owns the workspace." })
  accountId: string;

  @ApiProperty({ format: "uuid" })
  workspaceId: string;

  @ApiProperty({ example: "Test workspace 1" })
  workspaceName: string;

  @ApiProperty({ enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  channel: SocialChannel;

  @ApiProperty({ example: 3, description: "Tries made before it was given up." })
  attempts: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the last try ended." })
  endedAt: Date | null;
}

export class SocialAnalyticsDto {
  @ApiProperty({ type: [HistoryStateCountDto], description: "Channel accounts by where bringing in their past stands, in the states' order." })
  byHistory: HistoryStateCountDto[];

  @ApiProperty({ example: 0, description: "Connected channel accounts whose numbers were not read for longer than `notReadHours`." })
  notRead: number;

  @ApiProperty({ example: NOT_READ_HOURS })
  notReadHours: number;

  @ApiProperty({ example: 120, description: "Reads of a channel that worked, today and yesterday (UTC days)." })
  readsDone: number;

  @ApiProperty({ example: 2, description: "Reads of a channel that failed, today and yesterday (UTC days)." })
  readsFailed: number;

  @ApiProperty({ example: 40, description: "Pictures copied from channels into our storage, today and yesterday (UTC days)." })
  picturesCopied: number;

  @ApiProperty({ example: 1, description: "Pictures left out (refused, too large, or not fetched), today and yesterday (UTC days)." })
  picturesRefused: number;

  @ApiProperty({ example: 1800, description: "Channel posts stored." })
  posts: number;

  @ApiProperty({ example: 5400, description: "Daily rows stored: a channel's days and a post's days." })
  dailyRows: number;

  @ApiProperty({ example: 1500, description: "Pictures of channel posts in our storage." })
  pictures: number;

  @ApiProperty({ example: 180000000, description: "Their size, in bytes. Not counted against any workspace's storage." })
  pictureBytes: number;

  @ApiProperty({ type: [FailedHistoryDto], description: "The histories that failed, latest first, at most 100. Never a handle or a post's text." })
  failed: FailedHistoryDto[];
}
