import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, MaxLength } from "class-validator";
import type { PendingSignup } from "@/generated/prisma/client";
import { Locale } from "@/generated/prisma/enums";

/** A sign-up waiting for its email link, as staff see it. Never its password or token. */
export class PendingSignupDto {
  @ApiProperty({ format: "uuid", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f" })
  id: string;

  @ApiProperty({ example: "owner@example.test" })
  email: string;

  @ApiProperty({ description: "The name typed at sign-up.", example: "Test Owner" })
  name: string;

  @ApiProperty({ type: String, nullable: true, description: "Their own mobile, if they gave one.", example: "+201012345678" })
  phone: string | null;

  @ApiProperty({ description: "The first workspace's name.", example: "Test Business 1" })
  businessName: string;

  @ApiProperty({ enum: Locale, enumName: "Locale", example: "en" })
  locale: Locale;

  @ApiProperty({ format: "date-time", example: "2026-01-05T09:00:00.000Z" })
  createdAt: string;

  @ApiProperty({ description: "When its link stops working.", format: "date-time", example: "2026-01-06T09:00:00.000Z" })
  expiresAt: string;
}

export const toPendingSignup = (row: PendingSignup): PendingSignupDto => ({
  id: row.id,
  email: row.email,
  name: row.name,
  phone: row.phone,
  businessName: row.businessName,
  locale: row.locale,
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt.toISOString(),
});

export class PendingSignupQueryDto {
  @ApiProperty({ description: "The exact email, any case. No partial search, so staff cannot browse sign-ups.", example: "owner@example.test" })
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class VerifiedSignupDto {
  @ApiProperty({ description: "The new user.", format: "uuid", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f" })
  userId: string;

  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  accountId: string;

  @ApiProperty({ format: "uuid", example: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e" })
  workspaceId: string;
}
