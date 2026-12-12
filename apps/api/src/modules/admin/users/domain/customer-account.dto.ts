import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from "class-validator";
import { CursorPageDto } from "../../../../common/responses/cursor-page";
import { AccountDeletionStatus, AccountRole, AccountSuspensionReason, Currency, EmailSuppressionReason } from "../../../../generated/prisma/enums";
import { AuditEventDto } from "../../audit/audit.module";

/** A row of the staff's account list. Accounts have no name of their own: their workspaces' names show. */
export class CustomerAccountSummaryDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" }) id: string;
  @ApiProperty({ example: "Test Owner" }) ownerName: string;
  @ApiProperty({ example: "owner@example.test" }) ownerEmail: string;
  @ApiProperty({ type: [String], description: "Oldest first.", example: ["Test Business 1"] }) workspaceNames: string[];
  @ApiProperty({ description: "Everyone in the account, the owner included.", example: 3 }) memberCount: number;
  @ApiProperty({ description: "ISO 3166-1 alpha-2.", example: "EG" }) billingCountry: string;
  @ApiProperty({ enum: Currency, enumName: "Currency", example: "EGP" }) currency: Currency;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Set while a deletion is scheduled." }) deletionScheduledFor: string | null;
  @ApiProperty({ description: "Staff suspended it and have not lifted it.", example: false }) suspended: boolean;
}

export class CustomerAccountPageDto extends CursorPageDto(CustomerAccountSummaryDto) {}

export class CustomerAccountQueryDto {
  @ApiPropertyOptional({ description: "A workspace or owner name (part of it, any case), or an owner's exact email.", example: "Test Business", maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class CustomerMemberDto {
  @ApiProperty({ format: "uuid" }) userId: string;
  @ApiProperty({ example: "Test Member" }) name: string;
  @ApiProperty({ example: "member-1@example.test" }) email: string;
  @ApiProperty({ enum: AccountRole, enumName: "AccountRole", example: "member" }) role: AccountRole;
  @ApiProperty({ format: "date-time" }) joinedAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) lastSignInAt: string | null;
  @ApiProperty({ description: "Emails to this address stopped (bounce or complaint).", example: false }) emailSuppressed: boolean;
}

export class CustomerWorkspaceDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Test Business 1" }) name: string;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

export class CustomerInviteDto {
  @ApiProperty({ example: "new-member@example.test" }) email: string;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ format: "date-time" }) expiresAt: string;
}

export class CustomerDeletionDto {
  @ApiProperty({ enum: AccountDeletionStatus, enumName: "AccountDeletionStatus", example: "scheduled" }) status: AccountDeletionStatus;
  @ApiProperty({ format: "date-time" }) requestedAt: string;
  @ApiProperty({ format: "date-time" }) dueAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) finishedAt: string | null;
}

export class CustomerSuspensionDto {
  @ApiProperty({ enum: AccountSuspensionReason, enumName: "AccountSuspensionReason", example: "payment_issue" }) reason: AccountSuspensionReason;
  @ApiProperty({ type: String, nullable: true, description: "Shown to the customer as written." }) message: string | null;
  @ApiProperty({ format: "date-time" }) suspendedAt: string;
  @ApiProperty({ example: "Test admin-1" }) suspendedBy: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) liftedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) liftedBy: string | null;
}

/** One account, as staff see it: read-only, except suspending. */
export class CustomerAccountDetailDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "EG" }) billingCountry: string;
  @ApiProperty({ enum: Currency, enumName: "Currency", example: "EGP" }) currency: Currency;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "The owner's first sign-in." }) activatedAt: string | null;
  @ApiProperty({ type: [CustomerMemberDto], description: "The owner first, then by join date." }) members: CustomerMemberDto[];
  @ApiProperty({ type: [CustomerWorkspaceDto] }) workspaces: CustomerWorkspaceDto[];
  @ApiProperty({ type: [CustomerInviteDto] }) openInvites: CustomerInviteDto[];
  @ApiProperty({ type: [CustomerDeletionDto], description: "Newest first." }) deletions: CustomerDeletionDto[];
  @ApiProperty({ type: [CustomerSuspensionDto], description: "Newest first; the first is active when its liftedAt is null." }) suspensions: CustomerSuspensionDto[];
  @ApiProperty({ type: [AuditEventDto], description: "The last 50 audit events about the account, its workspaces, its members and recovery requests. Newest first." }) recentActivity: AuditEventDto[];
}

export class SuspendAccountDto {
  @ApiProperty({ description: "Why. Shown to the account's people, translated.", enum: AccountSuspensionReason, enumName: "AccountSuspensionReason", example: "payment_issue" })
  @IsIn(Object.values(AccountSuspensionReason))
  reason: AccountSuspensionReason;

  @ApiProperty({ type: String, nullable: true, description: "Optional words to the customer, shown as written. No internal notes.", example: "Contact support to update your billing details.", maxLength: 500 })
  @ValidateIf((_: unknown, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  message: string | null;
}

export class DailySeriesDto {
  @ApiProperty({ example: "signups_requested" }) name: string;
  @ApiProperty({ type: [Number], description: "One value per day of `days`." }) values: number[];
}

/** The numbers at the top of the account views (admin-views-bounces-and-recovery.md, Admin controls). */
export class CustomerOverviewDto {
  @ApiProperty({ type: [String], description: "The last 30 days, oldest first (YYYY-MM-DD, UTC).", example: ["2026-01-05"] }) days: string[];
  @ApiProperty({
    type: [DailySeriesDto],
    description:
      "Per day: signups_requested, signups_verified, sign_in_failed, sign_in_blocked, emails_sent, emails_failed, emails_suppressed, bounces, complaints, invites_sent, invites_accepted, deletions_requested, deletions_completed, recovery_requests, purge_failed.",
  })
  series: DailySeriesDto[];
  @ApiProperty({ example: 12 }) accounts: number;
  @ApiProperty({ example: 30 }) members: number;
  @ApiProperty({ example: 1 }) deletionsScheduled: number;
  @ApiProperty({ example: 0 }) suspended: number;
  @ApiProperty({ description: "Recovery requests waiting for staff (waiting or linked).", example: 1 }) recoveryWaiting: number;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the oldest of them was confirmed." }) recoveryOldestAt: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "The account purge job's last run." }) purgeLastRunAt: string | null;
}

export class SuppressionQueryDto {
  @ApiProperty({ description: "The exact address, any case.", example: "owner@example.test", maxLength: 254 })
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  email: string;
}

export class SuppressionDto {
  @ApiProperty({ example: "owner@example.test" }) email: string;
  @ApiProperty({ example: true }) suppressed: boolean;
  @ApiProperty({ enum: EmailSuppressionReason, enumName: "EmailSuppressionReason", nullable: true, example: "bounced" }) reason: EmailSuppressionReason | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) since: string | null;
}
