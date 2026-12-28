/** What approving a draft would do (docs/features/plan-and-tasks.md, What approving does), said before the person approves. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { PUBLISH_REASONS, type PublishReason } from "@/modules/core/social/social.module";
import { POST_CHANNELS, type PostChannel, UTC_OFFSET_MAX, UTC_OFFSET_MIN } from "./post-rules";
import { ROLE_IDS, type RoleId } from "./roles";
import { APPROVAL_EFFECTS, type ApprovalEffect } from "./task-approval-rules";

export class TaskApprovalQueryDto {
  @ApiPropertyOptional({ description: "The person's clock, as `task_approve` takes it: the days and times answered are the ones that approval would give. Left out: UTC.", example: -120, minimum: UTC_OFFSET_MIN, maximum: UTC_OFFSET_MAX })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(UTC_OFFSET_MIN)
  @Max(UTC_OFFSET_MAX)
  utcOffsetMinutes?: number;
}

export class PlannedPostDto {
  @ApiProperty({ enum: POST_CHANNELS, enumName: "PostChannel", nullable: true, description: "Null when the draft names none: it has nowhere to go out until a person picks one." })
  channel: PostChannel | null;

  @ApiProperty({ type: String, format: "date-time", description: "When it would go out." })
  at: Date;

  @ApiProperty({ description: "Whether it would go out as soon as this is approved (`at` is now)." })
  atOnce: boolean;

  @ApiProperty({ enum: PUBLISH_REASONS, enumName: "PostPublishReason", nullable: true, description: "What would stand in its way now (no connected account, no plan, a time that has passed: `missed`…): the calendar's own answer. Null when nothing does, and while publishing is off." })
  reason: PublishReason | null;
}

export class TaskApprovalDto {
  @ApiProperty({
    enum: APPROVAL_EFFECTS,
    enumName: "ApprovalEffect",
    description: "`full_model`: a 3D model's preview, whose full model is made next. `kept`: work asked for directly, saved to the workspace's files. `campaign_continues`: part of a campaign with other work not approved yet (`remaining`). `campaign_created`: the campaign's last work: its posts go on the calendar (`posts`). `campaign_done`: the campaign was created already, and this is added to it.",
  })
  effect: ApprovalEffect;

  @ApiProperty({ description: "Whether the caller may approve it: work asked for directly is kept by the account's owner and admins." })
  mayApprove: boolean;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", isArray: true, description: "The roles whose work waits for this draft and starts from it once approved." })
  starts: RoleId[];

  @ApiProperty({ description: "The campaign's other work that is not approved yet.", example: 2 })
  remaining: number;

  @ApiProperty({ type: [PlannedPostDto], description: "`campaign_created`: the posts it puts on the calendar, in order. Empty otherwise." })
  posts: PlannedPostDto[];

  @ApiProperty({ description: "Whether posts go out from here at all now (flag `social_publishing`). False: they are put on the calendar and nothing more." })
  publishing: boolean;
}
