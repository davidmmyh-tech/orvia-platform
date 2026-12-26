/**
 * A person's own mobile (sign-up-and-sign-in.md, Your mobile number): optional, private, and read as a
 * shopper's is. The dashboard's form reads it with the same function.
 */
import { applyDecorators, HttpStatus } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { COUNTRY } from "@orvistra/content";
import { phoneOf } from "@orvistra/templates";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

/** The body field: what was typed. `readPersonPhone` says whether it is a number. */
export const PersonPhoneField = () =>
  applyDecorators(
    ApiPropertyOptional({ type: String, nullable: true, description: "Your own Egyptian mobile, written any usual way. Empty or null: none. Never public.", example: "010 1234 5678", maxLength: 40 }),
    IsOptional(),
    IsString(),
    MaxLength(40),
  );

/** The number as it is kept, or null for none; anything typed that is not an Egyptian mobile is refused. */
export function readPersonPhone(typed: string | null | undefined): string | null {
  if (!typed?.trim()) return null;
  const phone = phoneOf(COUNTRY, typed);
  if (!phone) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "phone", rule: "invalid" }]);
  return phone;
}
