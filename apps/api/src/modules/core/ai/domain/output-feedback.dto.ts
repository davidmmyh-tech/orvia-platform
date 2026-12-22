import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { FeedbackRating, FeedbackReason } from "@/generated/prisma/enums";
import { MINE_MAX } from "./output-feedback";
import { MAX_FEEDBACK_NOTES } from "./output-feedback-rules";

/** The caller's own feedback on an output. */
export class OutputFeedbackDto {
  @ApiProperty({ enum: FeedbackRating, enumName: "FeedbackRating" })
  rating: FeedbackRating;

  @ApiProperty({ enum: FeedbackReason, enumName: "FeedbackReason", nullable: true, description: "Set when the output was reported." })
  reportReason: FeedbackReason | null;

  @ApiProperty({ type: String, nullable: true, description: "The caller's own notes on their report." })
  notes: string | null;
}

export class GiveOutputFeedbackDto {
  @ApiProperty({ enum: FeedbackRating, enumName: "FeedbackRating" })
  @IsIn(Object.values(FeedbackRating))
  rating: FeedbackRating;

  @ApiPropertyOptional({ enum: FeedbackReason, enumName: "FeedbackReason", nullable: true, description: "Makes it a report. Only with `not_good`." })
  @IsOptional()
  @IsIn(Object.values(FeedbackReason))
  reportReason?: FeedbackReason | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: MAX_FEEDBACK_NOTES, description: "Free text, any language. Only with a report reason.", example: "The price in the second line is not ours." })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_FEEDBACK_NOTES + 200)
  notes?: string | null;
}

export class MineQueryDto {
  @ApiProperty({ type: [String], maxItems: MINE_MAX, description: "The outputs, comma separated.", example: "8b4c…,0e1f…" })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.split(",").filter(Boolean) : value))
  @IsArray()
  @ArrayMaxSize(MINE_MAX)
  @IsUUID("all", { each: true })
  ids: string[];
}

export class MyOutputFeedbackDto extends OutputFeedbackDto {
  @ApiProperty({ format: "uuid" })
  outputId: string;
}

export class MyOutputFeedbackListDto {
  @ApiProperty({ type: [MyOutputFeedbackDto], description: "Only the outputs the caller rated." })
  items: MyOutputFeedbackDto[];
}
