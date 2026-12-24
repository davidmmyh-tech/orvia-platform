import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { DesignPaidWith, DesignRequestStatus } from "@/generated/prisma/enums";
import { CHANGES_MAX, DESIGN_PAGES, type DesignPage, MAX_PRICE, MAX_REFERENCES, MIN_REFERENCES, NOTES_MAX, REASON_MAX, REASON_MIN, REFERENCE_NOTE_MAX, REFERENCE_URL_MAX } from "./design-rules";

/** The shapes of custom design requests (docs/features/sites/custom-designs.md). */

export class DesignReferenceInputDto {
  @ApiPropertyOptional({ maxLength: REFERENCE_URL_MAX, example: "https://example.com", description: "A site or page they like: an http or https address. Each reference has a link, a picture or both." })
  @IsOptional()
  @IsString()
  @MaxLength(REFERENCE_URL_MAX)
  url?: string;

  @ApiPropertyOptional({ format: "uuid", description: "A picture uploaded with `designRequests_uploadPicture` and not sent yet." })
  @IsOptional()
  @IsUUID()
  pictureId?: string;

  @ApiProperty({ minLength: 1, maxLength: REFERENCE_NOTE_MAX, example: "The large product pictures and the calm colours." })
  @IsString()
  @MinLength(1)
  @MaxLength(REFERENCE_NOTE_MAX)
  note!: string;
}

export class CreateDesignRequestDto {
  @ApiProperty({ enum: DESIGN_PAGES, isArray: true, description: "The store's pages that matter most; none is fine." })
  @IsArray()
  @ArrayUnique()
  @IsIn([...DESIGN_PAGES], { each: true })
  pages!: DesignPage[];

  @ApiProperty({ maxLength: NOTES_MAX, description: "Anything else; empty is fine." })
  @IsString()
  @MaxLength(NOTES_MAX)
  notes!: string;

  @ApiProperty({ type: [DesignReferenceInputDto], minItems: MIN_REFERENCES, maxItems: MAX_REFERENCES })
  @IsArray()
  @ArrayMinSize(MIN_REFERENCES)
  @ArrayMaxSize(MAX_REFERENCES)
  @ValidateNested({ each: true })
  @Type(() => DesignReferenceInputDto)
  references!: DesignReferenceInputDto[];
}

export class RequestDesignChangesDto {
  @ApiProperty({ minLength: 1, maxLength: CHANGES_MAX, description: "What to change, in one message: the one round." })
  @IsString()
  @MinLength(1)
  @MaxLength(CHANGES_MAX)
  changes!: string;

  @ApiProperty({ type: [DesignReferenceInputDto], maxItems: MAX_REFERENCES, description: "References for the changes; none is fine." })
  @IsArray()
  @ArrayMaxSize(MAX_REFERENCES)
  @ValidateNested({ each: true })
  @Type(() => DesignReferenceInputDto)
  references!: DesignReferenceInputDto[];
}

export class PayDesignDto {
  @ApiProperty({ format: "uuid", description: "The caller's key for this attempt: the same key again answers the same payment." })
  @IsUUID()
  purchaseKey!: string;
}

export class DesignReferencePictureDto {
  @ApiProperty({ format: "uuid", description: "Name it in a reference within 24 hours; it is deleted after if no request takes it." })
  pictureId!: string;
}

export class DesignReferenceDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ description: "0: the request's. 1: the changes'." }) round!: number;
  @ApiProperty({ type: String, nullable: true }) url!: string | null;
  @ApiProperty() note!: string;
  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its picture, read with the request's picture route. Null: none, or deleted." }) pictureId!: string | null;
  @ApiProperty({ description: "It had a picture, deleted 30 days after the request ended." }) pictureRemoved!: boolean;
}

export class DesignRequestDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ enum: DesignRequestStatus, enumName: "DesignRequestStatus" }) status!: DesignRequestStatus;
  @ApiProperty({ format: "date-time" }) statusSince!: string;
  @ApiProperty({ enum: DESIGN_PAGES, isArray: true }) pages!: DesignPage[];
  @ApiProperty() notes!: string;
  @ApiProperty({ type: Number, nullable: true, description: "Its price in piastres (EGP), from acceptance. Null before, and with a free design." }) price!: number | null;
  @ApiProperty({ enum: DesignPaidWith, enumName: "DesignPaidWith", nullable: true, description: "How it is paid, from acceptance." }) paidWith!: DesignPaidWith | null;
  @ApiProperty({ type: String, nullable: true, description: "Staff's words when they declined it, as written." }) declineReason!: string | null;
  @ApiProperty({ type: String, nullable: true, description: "The design made for it, from `ready`: a template the store may choose." }) templateKey!: string | null;
  @ApiProperty({ type: String, nullable: true, description: "The one round of changes asked for." }) changes!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) changesAt!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) endedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "Awaiting payment: when it is cancelled if not paid." }) payBy!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "Ready: when it counts as delivered if the store has not switched to it." }) deliverBy!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its payment, once one was started: its receipt is in billing." }) paymentId!: string | null;
  @ApiProperty({ type: String, nullable: true, description: "A payment waiting on the provider's page: where to go back to it." }) checkoutUrl!: string | null;
  @ApiProperty({ description: "Whether the caller may cancel it now: before work starts." }) canCancel!: boolean;
  @ApiProperty({ description: "Whether the one round of changes can be asked for now." }) canAskChanges!: boolean;
  @ApiProperty({ type: [DesignReferenceDto] }) references!: DesignReferenceDto[];
}

export class DesignsDto {
  @ApiProperty({ description: "Whether new requests are taken (the `custom_designs` flag). Requests already sent go on either way." }) open!: boolean;
  @ApiProperty({ description: "Free designs the account has left: the next accepted request uses one, and nothing is paid." }) freeDesigns!: number;
  @ApiProperty({ description: "Whether payments can be taken now." }) paymentsOpen!: boolean;
  @ApiProperty({ description: "Payments are simulated (test money)." }) simulated!: boolean;
  @ApiProperty({ type: [DesignRequestDto], description: "This store's requests, newest first." }) requests!: DesignRequestDto[];
}

export class DesignPaymentDto {
  @ApiProperty({ enum: ["pending", "succeeded", "failed"] }) status!: "pending" | "succeeded" | "failed";
  @ApiProperty({ format: "uuid" }) paymentId!: string;
  @ApiProperty({ type: String, nullable: true, description: "Pending with a provider: its page to pay on." }) checkoutUrl!: string | null;
  @ApiProperty({ type: DesignRequestDto }) request!: DesignRequestDto;
}

// ---- Staff ----

export class StaffDesignRequestDto extends DesignRequestDto {
  @ApiProperty({ format: "uuid" }) accountId!: string;
  @ApiProperty({ type: String, nullable: true, description: "The account's owner, who staff know it by." }) ownerName!: string | null;
  @ApiProperty({ format: "uuid" }) workspaceId!: string;
  @ApiProperty() workspaceName!: string;
  @ApiProperty({ type: String, nullable: true, description: "The store's address name, once it has one." }) storeSlug!: string | null;
  @ApiProperty({ type: String, nullable: true }) requestedByName!: string | null;
  @ApiProperty({ type: String, nullable: true, description: "Staff's reason for a price other than the default. Never shown to the merchant." }) priceReason!: string | null;
  @ApiProperty({ description: "Free designs the account has left now." }) freeDesignsLeft!: number;
  @ApiProperty({ description: "In its status longer than it should be." }) stuck!: boolean;
  @ApiProperty({ description: "Whether it can be taken into review now: only when just sent." }) canReview!: boolean;
  @ApiProperty({ description: "Whether it can be accepted now: before anyone started it." }) canAccept!: boolean;
  @ApiProperty({ description: "Whether it can be declined now: before it is accepted." }) canDecline!: boolean;
  @ApiProperty({ description: "Whether its design can be released now: while it is being made, first or after the changes." }) canRelease!: boolean;
}

export class StaffDesignRequestRowDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ enum: DesignRequestStatus, enumName: "DesignRequestStatus" }) status!: DesignRequestStatus;
  @ApiProperty({ format: "date-time" }) statusSince!: string;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, description: "The account's owner, who staff know it by." }) ownerName!: string | null;
  @ApiProperty() workspaceName!: string;
  @ApiProperty({ enum: DesignPaidWith, enumName: "DesignPaidWith", nullable: true }) paidWith!: DesignPaidWith | null;
  @ApiProperty({ type: Number, nullable: true }) price!: number | null;
  @ApiProperty() stuck!: boolean;
}

export class DesignStatusCountDto {
  @ApiProperty({ enum: DesignRequestStatus, enumName: "DesignRequestStatus" }) status!: DesignRequestStatus;
  @ApiProperty() count!: number;
  @ApiProperty({ description: "Of those, in the status longer than it should be." }) stuck!: number;
}

export class StaffDesignRequestsDto {
  @ApiProperty({ type: [StaffDesignRequestRowDto], description: "Oldest in its status first, up to 100." }) requests!: StaffDesignRequestRowDto[];
  @ApiProperty({ type: [DesignStatusCountDto], description: "Every request, per status." }) counts!: DesignStatusCountDto[];
}

export class ListStaffDesignRequestsDto {
  @ApiPropertyOptional({ enum: DesignRequestStatus, enumName: "DesignRequestStatus", description: "Only these. None: those that have not ended." })
  @IsOptional()
  @IsIn(Object.values(DesignRequestStatus))
  status?: DesignRequestStatus;
}

export class AcceptDesignDto {
  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PRICE, description: "Its price in piastres. Left out: the default price. Not used when a free design pays for it." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  price?: number;

  @ApiPropertyOptional({ minLength: REASON_MIN, maxLength: REASON_MAX, description: "Required with a price other than the default; staff's own." })
  @IsOptional()
  @IsString()
  @MinLength(REASON_MIN)
  @MaxLength(REASON_MAX)
  reason?: string;
}

export class StaffReasonDto {
  @ApiProperty({ minLength: REASON_MIN, maxLength: REASON_MAX })
  @IsString()
  @MinLength(REASON_MIN)
  @MaxLength(REASON_MAX)
  reason!: string;
}

export class ReleaseDesignDto {
  @ApiProperty({ description: "The private template made for it, released: it is granted to the account." })
  @IsString()
  @MaxLength(60)
  templateKey!: string;
}

export class DesignSettingsDto {
  @ApiProperty({ type: Number, nullable: true, description: "The default price in piastres. Null: none yet, so each request is accepted with a price typed for it." }) price!: number | null;
  @ApiProperty({ description: "Send it back with a change." }) revision!: number;
  @ApiProperty({ type: [String], description: "Every private template released, for granting." }) privateTemplates!: string[];
}

export class SetDesignPriceDto {
  @ApiProperty({ type: Number, nullable: true, minimum: 1, maximum: MAX_PRICE })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  price!: number | null;

  @ApiProperty({ description: "The revision read." })
  @IsInt()
  revision!: number;
}

export class TemplateGrantDto {
  @ApiProperty() templateKey!: string;
  @ApiProperty({ type: String, nullable: true, format: "uuid" }) requestId!: string | null;
  @ApiProperty({ format: "date-time" }) grantedAt!: string;
  @ApiProperty({ description: "The account's stores that use it now." }) storesUsing!: number;
}

export class TemplateGrantsDto {
  @ApiProperty({ type: [TemplateGrantDto] }) grants!: TemplateGrantDto[];
  @ApiProperty({ type: [String], description: "Every private template released, for granting." }) privateTemplates!: string[];
}

export class DesignPictureQueryDto {
  @ApiPropertyOptional({ enum: ["thumbnail"] })
  @IsOptional()
  @IsIn(["thumbnail"])
  variant?: "thumbnail";
}
