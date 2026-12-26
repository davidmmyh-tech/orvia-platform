/** What the posts routes take and answer (docs/features/posts-and-calendar.md, Routes). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsDate, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { PostPublishDto } from "@/modules/core/social/social.module";
import { hashtagsOf, POST_CAPTION_MAX, POST_CHANNELS, POST_CTA_MAX, POST_HASHTAG_MAX, POST_HASHTAGS_MAX, type PostChannel } from "./post-rules";

const trimmed = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class PostVideoDto {
  @ApiProperty({ format: "uuid", description: "The video, a workspace file: read by the files' content endpoint, which answers ranges, and its poster as that file's `thumbnail`." })
  fileId: string;

  @ApiProperty({ description: "In pixels.", example: 720 })
  width: number;

  @ApiProperty({ description: "In pixels.", example: 1280 })
  height: number;

  @ApiProperty({ description: "How long it plays, in milliseconds.", example: 10_000 })
  durationMs: number;
}

export class PostDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  campaignId: string;

  @ApiProperty({ description: "The campaign's name in lists.", example: "Sell the winter gift sets" })
  campaignTitle: string;

  @ApiProperty({ enum: POST_CHANNELS, enumName: "PostChannel", nullable: true, description: "The channel it is published on. Null when the draft did not say; a post needs one before it can be published." })
  channel: PostChannel | null;

  @ApiProperty({ description: "The words that are published.", maxLength: POST_CAPTION_MAX })
  caption: string;

  @ApiProperty({ type: String, nullable: true, maxLength: POST_CTA_MAX, description: "One short line that asks for the next step. Null when the post has none.", example: "Shop now: link in bio." })
  callToAction: string | null;

  @ApiProperty({ type: [String], description: "Its hashtags, without their #.", example: ["gifts", "winter"] })
  hashtags: string[];

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Its picture, a workspace file. Null when it has none, and once the file is gone." })
  fileId: string | null;

  @ApiProperty({ type: PostVideoDto, nullable: true, description: "Its video, the Videographer's. With one the post goes out as a video and its picture is the video's cover. Null when it has none, once a person took it off, and once the file is gone." })
  video: PostVideoDto | null;

  @ApiProperty({ description: "Whether the post's campaign has a video for it: with no `video`, it can be put back on (`posts_save` with `video: true`)." })
  videoAvailable: boolean;

  @ApiProperty({ type: String, format: "date-time", description: "When it is planned to go out: the Social manager's schedule at first, then wherever the person moved it." })
  scheduledAt: Date;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ type: PostPublishDto, description: "Its way out to its channel (docs/features/social-publishing.md)." })
  publish: PostPublishDto;
}

export class PostsDto {
  @ApiProperty({ type: [PostDto], description: "The posts planned between `from` and `to`, earliest first." })
  posts: PostDto[];
}

export class ListPostsDto {
  @ApiProperty({ type: String, format: "date-time", description: "The start of the days shown, included." })
  @Type(() => Date)
  @IsDate()
  from: Date;

  @ApiProperty({ type: String, format: "date-time", description: "The end of the days shown, not included. At most 62 days after `from`." })
  @Type(() => Date)
  @IsDate()
  to: Date;
}

export class SavePostDto {
  @ApiProperty({ enum: POST_CHANNELS, enumName: "PostChannel", nullable: true, description: "The channel it is published on." })
  @IsOptional()
  @IsIn(POST_CHANNELS)
  channel: PostChannel | null = null;

  @ApiProperty({ minLength: 1, maxLength: POST_CAPTION_MAX, description: "The words that are published." })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(POST_CAPTION_MAX)
  caption: string;

  @ApiProperty({ type: String, nullable: true, maxLength: POST_CTA_MAX, description: "One short line that asks for the next step. Null or empty: none." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value))
  @IsOptional()
  @IsString()
  @MaxLength(POST_CTA_MAX)
  callToAction: string | null = null;

  @ApiProperty({ type: [String], maxItems: POST_HASHTAGS_MAX, description: `With or without their #; kept without it, each once. Each up to ${String(POST_HASHTAG_MAX)} characters.`, example: ["gifts", "#winter"] })
  @Transform(({ value }: { value: unknown }) => (Array.isArray(value) && value.every((tag) => typeof tag === "string") && value.length <= POST_HASHTAGS_MAX ? hashtagsOf(value as string[]) : value))
  @IsArray()
  @ArrayMaxSize(POST_HASHTAGS_MAX)
  @IsString({ each: true })
  hashtags: string[];

  @ApiProperty({ type: String, format: "date-time", description: "The day and time it is moved to." })
  @Type(() => Date)
  @IsDate()
  scheduledAt: Date;

  @ApiPropertyOptional({ description: "Its video. `false`: taken off, so the picture goes out. `true`: the campaign's video put back on; `validation_failed` under `video` (`exists`) when the campaign has none for it. Left out: as it is." })
  @IsOptional()
  @IsBoolean()
  video?: boolean;
}
