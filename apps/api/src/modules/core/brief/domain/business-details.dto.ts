/** A business's details as the API takes and answers them (docs/features/business-details.md). */
import { ApiExtraModels, ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { BUSINESS_BOUNDS, MAP_HOSTS } from "@orvistra/templates";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BusinessSpanDto {
  @ApiProperty({ example: "10:00", description: "24-hour, `HH:mm`." })
  @IsString()
  @Matches(TIME)
  from!: string;

  @ApiProperty({ example: "18:00", description: "24-hour, `HH:mm`, after `from`." })
  @IsString()
  @Matches(TIME)
  to!: string;
}

/** Per weekday (`0` Sunday to `6` Saturday), up to two spans in order: the shape a store's chat hours have. */
@ApiExtraModels(BusinessSpanDto)
export class BusinessHoursDto {
  @ApiProperty({
    type: "object",
    additionalProperties: { type: "array", items: { $ref: "#/components/schemas/BusinessSpanDto" } },
    example: { "0": [{ from: "10:00", to: "18:00" }], "5": [] },
    description: "Every weekday from `0` (Sunday) to `6`; an empty list is a day it is closed.",
  })
  @IsObject()
  days!: Record<string, BusinessSpanDto[]>;
}

/** The one address, as it is typed and kept: places by their keys in the checkout's list. */
export class BusinessAddressDto {
  @ApiProperty({ example: "CAI", description: "A governorate's key in the platform's list of places (the checkout's)." })
  @IsString()
  @MaxLength(20)
  governorate!: string;

  @ApiProperty({ example: "3", description: "An area's key in that governorate, or `other` with `areaText`." })
  @IsString()
  @MaxLength(20)
  area!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BUSINESS_BOUNDS.area, example: null, description: "The area as typed, when `area` is `other`." })
  @IsOptional()
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.area)
  areaText?: string | null;

  @ApiProperty({ maxLength: BUSINESS_BOUNDS.street, example: "12 Test Street, floor 2", description: "The street, building and floor, in one line." })
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.street)
  street!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BUSINESS_BOUNDS.landmark, example: "Beside the test pharmacy" })
  @IsOptional()
  @IsString()
  // Checked by the rules, so a long one is answered under its own field (`address.landmark`, `too_long`).
  @MaxLength(BUSINESS_BOUNDS.landmark * 4)
  landmark?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BUSINESS_BOUNDS.mapsLink, example: "https://maps.app.goo.gl/test1", description: `A pasted https link to a map, on one of: ${MAP_HOSTS.join(", ")}. Never opened by the server.` })
  @IsOptional()
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.mapsLink)
  mapsLink?: string | null;
}

export class SaveBusinessDetailsDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: "01001234567", description: "The number to call: an Egyptian mobile, or a landline with its area code (0 or +20 first), written any usual way; kept as `+` and digits. Empty or null: none. Public once set." })
  @IsOptional()
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.phone * 2)
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: "01001234567", description: "The WhatsApp number: an Egyptian mobile, kept as `+` and digits. Public once set; a store with no order number of its own takes orders on it." })
  @IsOptional()
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.phone * 2)
  whatsapp?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: "hello@test-shop-1.example", description: "The email shoppers write to. Public once set. Never filled from the owner's sign-in email." })
  @IsOptional()
  @IsString()
  @MaxLength(BUSINESS_BOUNDS.email * 2)
  email?: string | null;

  @ApiPropertyOptional({ type: BusinessAddressDto, nullable: true, description: "The business's one address, whole or null. Private until `showAddress` is on." })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessAddressDto)
  address?: BusinessAddressDto | null;

  @ApiPropertyOptional({ type: BusinessHoursDto, nullable: true, description: "Opening hours. Null, or no day open: not said." })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  hours?: BusinessHoursDto | null;

  @ApiProperty({ description: "Show the address to shoppers (the store's pages, what the team puts on a piece, the brief the team reads). Refused without an address." })
  @IsBoolean()
  showAddress!: boolean;
}

export class BusinessDetailsDto {
  @ApiProperty({ type: String, nullable: true, example: "+201001234567", description: "`+` and digits." })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "+201001234567", description: "`+` and digits." })
  whatsapp!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "hello@test-shop-1.example" })
  email!: string | null;

  @ApiProperty({ type: BusinessAddressDto, nullable: true })
  address!: BusinessAddressDto | null;

  @ApiProperty({ type: BusinessHoursDto, nullable: true })
  hours!: BusinessHoursDto | null;

  @ApiProperty({ description: "False until the business chooses to show its address: nothing of the address is then shown or put on anything." })
  showAddress!: boolean;

  @ApiProperty({ description: "Whether this person may change them: the owner and admins." })
  canEdit!: boolean;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Null: never saved." })
  updatedAt!: Date | null;
}

class PlaceNameDto {
  @ApiProperty({ example: "Maadi" })
  en!: string;

  @ApiProperty({ example: "المعادي" })
  ar!: string;
}

class PlaceDto {
  @ApiProperty({ example: "3" })
  key!: string;

  @ApiProperty({ type: PlaceNameDto })
  name!: PlaceNameDto;
}

class PublicAddressDto {
  @ApiProperty({ type: PlaceDto })
  governorate!: PlaceDto;

  @ApiProperty({ type: PlaceDto, description: "The listed area, or the typed one (`key` is `other`, the same text in both languages)." })
  area!: PlaceDto;

  @ApiProperty({ example: "12 Test Street, floor 2" })
  street!: string;

  @ApiProperty({ type: String, nullable: true })
  landmark!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "An https link to a map." })
  mapsLink!: string | null;
}

/** `BusinessContact` of `@orvistra/templates`: what the public may know of how to reach a business. */
export class BusinessContactDto {
  @ApiProperty({ type: String, nullable: true, example: "+201001234567" })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "+201001234567" })
  whatsapp!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "hello@test-shop-1.example" })
  email!: string | null;

  @ApiProperty({ type: PublicAddressDto, nullable: true, description: "Null while the business keeps its address private, whatever it typed." })
  address!: PublicAddressDto | null;

  @ApiProperty({ type: BusinessHoursDto, nullable: true })
  hours!: BusinessHoursDto | null;
}
