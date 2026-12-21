import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsDefined, IsIn, IsString, MaxLength, ValidateNested } from "class-validator";
import { AddressInputDto } from "./checkout.dto";
import type { OrderStatus } from "@/generated/prisma/enums";
import { ORDER_STATUSES } from "./order-rules";
import { OrderAddressDto } from "./orders.dto";
import { EMAIL_MAX } from "./shopper-rules";

/** What the API takes and answers for a shopper's account in a store (docs/features/commerce/shopper-accounts.md). */

export class AskCodeDto {
  @ApiProperty({ maxLength: EMAIL_MAX })
  @IsString()
  @MaxLength(EMAIL_MAX)
  email!: string;

  @ApiProperty({ enum: ["en", "ar"], description: "The page's language: the email's." })
  @IsIn(["en", "ar"])
  language!: "en" | "ar";
}

export class ShopperSignInDto {
  @ApiProperty({ maxLength: EMAIL_MAX })
  @IsString()
  @MaxLength(EMAIL_MAX)
  email!: string;

  @ApiProperty({ maxLength: 20, description: "The code as typed: spaces and Arabic digits are read." })
  @IsString()
  @MaxLength(20)
  code!: string;
}

export class SignedInDto {
  @ApiProperty({ description: "The session's token, for the account's cookie on the store's host. Only this answer carries it." })
  session!: string;
}

export class SaveAddressDto {
  @ApiProperty({ type: AddressInputDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => AddressInputDto)
  address!: AddressInputDto;
}

export class ShopperAddressDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: OrderAddressDto, description: "As an order keeps it." })
  address!: OrderAddressDto;

  @ApiProperty({ type: AddressInputDto, description: "As the checkout's form takes it, to fill the form." })
  input!: AddressInputDto;
}

export class ShopperOrderRowDto {
  @ApiProperty()
  reference!: string;

  @ApiProperty({ format: "date-time" })
  placedAt!: string;

  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  status!: OrderStatus;

  @ApiProperty({ description: "Minor units." })
  total!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: String, nullable: true, description: "The secret of the order's own page. Null for an order from before links were kept." })
  token!: string | null;
}

export class ShopperAccountDto {
  @ApiProperty()
  email!: string;

  @ApiProperty({ type: [ShopperAddressDto] })
  addresses!: ShopperAddressDto[];

  @ApiProperty({ type: [ShopperOrderRowDto], description: "The store's orders placed with this email, as a guest too, the newest first; the last 50." })
  orders!: ShopperOrderRowDto[];
}

/** Orvistra's staff, answering a shopper's request (owner, 2026-12-20). */
export class StaffShopperDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  lastSignedInAt!: string;

  @ApiProperty()
  addresses!: number;

  @ApiProperty({ description: "The store's orders placed with the email." })
  orders!: number;
}

export class FindShopperDto {
  @ApiProperty({ maxLength: EMAIL_MAX })
  @IsString()
  @MaxLength(EMAIL_MAX)
  email!: string;
}

/** Everything a store keeps about a shopper, to hand them: the account, its addresses and the orders placed with the email, as placed. */
export class ShopperExportDto {
  @ApiProperty({ type: "object", additionalProperties: true, description: "`email`, `createdAt`, `lastSignedInAt`." })
  account!: Record<string, unknown>;

  @ApiProperty({ type: "array", items: { type: "object", additionalProperties: true }, description: "Each `address`, as an order keeps one, and `savedAt`." })
  addresses!: Array<Record<string, unknown>>;

  @ApiProperty({ type: "array", items: { type: "object", additionalProperties: true }, description: "The store's orders placed with the email: who, where, the lines and the amounts, as placed." })
  orders!: Array<Record<string, unknown>>;
}
