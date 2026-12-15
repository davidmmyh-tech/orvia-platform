/**
 * An audit event as staff read it, the page of them, and the filters of the list
 * (feature-flags-and-audit.md).
 */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { CursorPageDto } from "@/common/responses/cursor-page";
import type { AuditEvent } from "@/generated/prisma/client";
import { AuditActorType } from "@/generated/prisma/enums";

export class AuditEventDto {
  @ApiProperty({ format: "uuid", example: "8d0f7c3e-1a2b-4c5d-9e8f-0a1b2c3d4e5f" }) id: string;
  @ApiProperty({ format: "date-time" }) occurredAt: string;
  @ApiProperty({ enum: AuditActorType, enumName: "AuditActorType", example: "staff" }) actorType: AuditActorType;
  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Null for `system`." }) actorId: string | null;
  @ApiProperty({ description: "Machine name, for example `flag.changed`. The admin translates it.", example: "flag.changed" }) action: string;
  @ApiProperty({ example: "flag" }) targetType: string;
  @ApiProperty({ example: "customer_signup" }) targetId: string;
  @ApiProperty({ type: Object, nullable: true, description: "Changed fields before the change.", example: { enabled: false } })
  before: Record<string, unknown> | null;
  @ApiProperty({ type: Object, nullable: true, description: "Changed fields after the change.", example: { enabled: true } })
  after: Record<string, unknown> | null;
  @ApiProperty({ type: String, nullable: true, description: "Joins the record to the request's log lines." }) requestId: string | null;
}

export class AuditEventPageDto extends CursorPageDto(AuditEventDto) {}

export function toAuditEvent(event: AuditEvent): AuditEventDto {
  return {
    id: event.id,
    occurredAt: event.occurredAt.toISOString(),
    actorType: event.actorType,
    actorId: event.actorId,
    action: event.action,
    targetType: event.targetType,
    targetId: event.targetId,
    before: (event.before as Record<string, unknown> | null) ?? null,
    after: (event.after as Record<string, unknown> | null) ?? null,
    requestId: event.requestId,
  };
}

export class ListAuditEventsQueryDto {
  @ApiPropertyOptional({ description: "Only events about this kind of target.", example: "flag" })
  @IsOptional()
  @Matches(/^[a-z_]{1,40}$/)
  targetType?: string;

  @ApiPropertyOptional({ description: "Only events about this target (with targetType).", example: "customer_signup" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  targetId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Only events by this actor." })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
