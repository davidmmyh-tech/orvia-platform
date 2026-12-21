/** What staff see and send about stores (docs/features/sites/abuse-controls.md), and what a visitor sends to report one. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from "class-validator";
import { StoreDomainStatus } from "@/generated/prisma/enums";
import { STORE_STATES, type StoreState } from "./store-state-rules";

export const STORE_REPORT_REASONS = ["scam", "illegal_products", "counterfeit", "offensive", "other"] as const;
export type StoreReportReasonKey = (typeof STORE_REPORT_REASONS)[number];
export const REPORT_NOTE_MAX = 1000;

export const STORE_LIST_FILTERS = ["all", "published", "suspended", "reported"] as const;
export type StoreListFilter = (typeof STORE_LIST_FILTERS)[number];
export const REPORT_LIST_STATUSES = ["open", "closed"] as const;
export type ReportListStatus = (typeof REPORT_LIST_STATUSES)[number];

export class AdminStoreDomainDto {
  @ApiProperty({ example: "www.example.com" })
  hostname!: string;

  @ApiProperty({ enum: Object.values(StoreDomainStatus), enumName: "StoreDomainStatus" })
  status!: StoreDomainStatus;
}

export class AdminStoreDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "test-store-1" })
  slug!: string;

  @ApiProperty({ type: String, nullable: true, description: "The store's public address, when the API is told where stores are served." })
  url!: string | null;

  @ApiProperty({ type: AdminStoreDomainDto, nullable: true, description: "The domain of its own it asked for, wherever that stands (own-domains.md)." })
  ownDomain!: AdminStoreDomainDto | null;

  @ApiProperty({ format: "uuid" })
  accountId!: string;

  @ApiProperty({ format: "uuid" })
  workspaceId!: string;

  @ApiProperty()
  workspaceName!: string;

  @ApiProperty({ description: "The account owner's address, or empty when the account has none." })
  ownerEmail!: string;

  @ApiProperty({ enum: STORE_STATES, enumName: "StoreState" })
  state!: StoreState;

  @ApiProperty({ type: String, format: "date-time" })
  setUpAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  suspendedAt!: string | null;

  @ApiProperty({ description: "Reports about it that staff have not closed." })
  openReports!: number;
}

export class AdminStoresPageDto {
  @ApiProperty({ type: [AdminStoreDto] })
  items!: AdminStoreDto[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null;
}

export class ListStoresQuery {
  @ApiPropertyOptional({ enum: STORE_LIST_FILTERS, enumName: "StoreListFilter", description: "`published`: published and not suspended, whatever its workspace's plan. `reported`: with an open report. Default `all`." })
  @IsOptional()
  @IsIn(STORE_LIST_FILTERS)
  filter?: StoreListFilter;

  @ApiPropertyOptional({ description: "Part of the store's slug or of its own domain." })
  @IsOptional()
  @IsString()
  @MaxLength(253)
  q?: string;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class StoreNumbersDto {
  @ApiProperty({ description: "Stores that have an address." })
  setUp!: number;

  @ApiProperty({ description: "Published and not suspended. Some may be unavailable: that depends on each workspace's plan and is not counted here." })
  published!: number;

  @ApiProperty()
  suspended!: number;

  @ApiProperty({ description: "Set up in the last 7 days." })
  setUpLast7Days!: number;

  @ApiProperty({ description: "Published in the last 7 days and still published." })
  publishedLast7Days!: number;

  @ApiProperty({ description: "Reports staff have not closed." })
  openReports!: number;

  @ApiProperty({ description: "Addresses staff took back." })
  blockedAddresses!: number;

  @ApiProperty({ description: "Runs of the fill action in the last 30 days that wrote a store's texts." })
  fillsUsed!: number;

  @ApiProperty({ description: "Runs of the fill action in the last 30 days that wrote nothing: refused for credits or a plan, or nothing usable came back." })
  fillsFailed!: number;

  @ApiProperty({ description: "Runs waiting or working now. One that stays is ended after 10 minutes." })
  fillsRunning!: number;
}

export class SuspendStoreDto {
  @ApiProperty({ description: "True to suspend, false to lift the suspension." })
  @IsBoolean()
  suspended!: boolean;

  @ApiProperty({ minLength: 3, maxLength: 500, description: "Why; kept in the audit trail and never shown to the merchant." })
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class TakeBackAddressDto {
  @ApiProperty({ minLength: 3, maxLength: 500, description: "Why; kept in the audit trail." })
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class CreateStoreReportDto {
  @ApiProperty({ enum: STORE_REPORT_REASONS, enumName: "StoreReportReason" })
  @IsIn(STORE_REPORT_REASONS)
  reason!: StoreReportReasonKey;

  @ApiPropertyOptional({ maxLength: REPORT_NOTE_MAX, description: "The visitor's own words." })
  @IsOptional()
  @IsString()
  @MaxLength(REPORT_NOTE_MAX)
  note?: string;

  @ApiPropertyOptional({ maxLength: 254, description: "Where staff may write back. Cleared 90 days after the report is closed." })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  contactEmail?: string;
}

export class StoreReportDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ format: "uuid" })
  storeId!: string;

  @ApiProperty({ type: String, nullable: true, description: "Null for a store whose address was taken back since." })
  storeSlug!: string | null;

  @ApiProperty({ description: "Whether the store is suspended now." })
  storeSuspended!: boolean;

  @ApiProperty({ enum: STORE_REPORT_REASONS, enumName: "StoreReportReason" })
  reason!: StoreReportReasonKey;

  @ApiProperty()
  note!: string;

  @ApiProperty({ type: String, nullable: true })
  contactEmail!: string | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  closedAt!: string | null;
}

export class StoreReportsPageDto {
  @ApiProperty({ type: [StoreReportDto] })
  items!: StoreReportDto[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null;
}

export class ListStoreReportsQuery {
  @ApiPropertyOptional({ enum: REPORT_LIST_STATUSES, enumName: "StoreReportStatus", description: "Default `open`." })
  @IsOptional()
  @IsIn(REPORT_LIST_STATUSES)
  status?: ReportListStatus;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}
