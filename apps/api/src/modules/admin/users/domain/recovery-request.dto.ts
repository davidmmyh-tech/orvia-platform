import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from "class-validator";
import { CursorPageDto } from "../../../../common/responses/cursor-page";
import { AccountRecoveryRejection, AccountRecoveryStatus, Locale } from "../../../../generated/prisma/enums";
import { RECOVERY_QUESTIONS } from "../../../customer/recovery/recovery.module";
import { CustomerAccountDetailDto } from "./customer-account.dto";

/** A recovery request in the staff queue. */
export class RecoveryRequestSummaryDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: AccountRecoveryStatus, enumName: "AccountRecoveryStatus", example: "waiting" }) status: AccountRecoveryStatus;
  @ApiProperty({ example: "Test Owner" }) name: string;
  @ApiProperty({ example: "new-owner@example.test" }) newEmail: string;
  @ApiProperty({ type: String, nullable: true, description: "Null: they don't remember it.", example: "owner@example.test" }) oldEmail: string | null;
  @ApiProperty({ format: "date-time" }) requestedAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) confirmedAt: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) accountId: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Linked: when an admin may approve (24 hours after linking)." }) approvableAt: string | null;
}

export class RecoveryRequestPageDto extends CursorPageDto(RecoveryRequestSummaryDto) {}

export class RecoveryAnswerDto {
  @ApiProperty({ enum: RECOVERY_QUESTIONS, enumName: "RecoveryQuestion", example: "businessName" }) question: string;
  @ApiProperty({ type: String, nullable: true, description: "As written. Null: \"I don't remember\"." }) answer: string | null;
}

/** One request, read beside the linked account's basic details. The system never judges the answers. */
export class RecoveryRequestDto extends RecoveryRequestSummaryDto {
  @ApiProperty({ enum: Locale, enumName: "Locale", example: "en" }) locale: Locale;
  @ApiProperty({ type: [RecoveryAnswerDto], description: "Every question, in the form's order." }) answers: RecoveryAnswerDto[];
  @ApiProperty({ type: String, format: "date-time", nullable: true }) linkedAt: string | null;
  @ApiProperty({ type: String, nullable: true, description: "The staff member who linked it; null when linked by its old email, or not linked." }) linkedBy: string | null;
  @ApiProperty({ description: "Linked by its old email, at confirmation.", example: false }) linkedAutomatically: boolean;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) decidedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) decidedBy: string | null;
  @ApiProperty({ enum: AccountRecoveryRejection, enumName: "AccountRecoveryRejection", nullable: true }) rejection: AccountRecoveryRejection | null;
  @ApiProperty({ type: String, nullable: true, description: "Why the admin approved or rejected." }) staffNote: string | null;
  @ApiProperty({ description: "Requests linked to this account in the last 7 days (the limit is 3). 0 when not linked.", example: 1 }) linkedThisWeek: number;
  @ApiProperty({ type: CustomerAccountDetailDto, nullable: true, description: "The linked account's basic details, for the review." }) account: CustomerAccountDetailDto | null;
}

export class RecoveryRequestQueryDto {
  @ApiPropertyOptional({ enum: AccountRecoveryStatus, enumName: "AccountRecoveryStatus", description: "Default: those waiting for staff (waiting and linked)." })
  @IsOptional()
  @IsIn(Object.values(AccountRecoveryStatus))
  status?: AccountRecoveryStatus;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class LinkRecoveryDto {
  @ApiProperty({ format: "uuid", description: "The account the answers describe." })
  @IsUUID()
  accountId: string;
}

export class ApproveRecoveryDto {
  @ApiProperty({ description: "Why the admin is convinced. Kept with the request.", example: "Answers match the workspaces, team and sign-up month.", minLength: 1, maxLength: 1000 })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  note: string;
}

export class RejectRecoveryDto {
  @ApiProperty({ enum: AccountRecoveryRejection, enumName: "AccountRecoveryRejection", example: "not_convinced" })
  @IsIn(Object.values(AccountRecoveryRejection))
  reason: AccountRecoveryRejection;

  @ApiProperty({ type: String, nullable: true, description: "For staff only; the person never sees it.", maxLength: 1000 })
  @ValidateIf((_: unknown, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(1000)
  note: string | null;
}
