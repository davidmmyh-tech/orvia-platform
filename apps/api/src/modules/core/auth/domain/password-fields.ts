/**
 * Validation shared by every body that carries a password or a link's token: a new password (12 to 128
 * characters), the current one, a token.
 */
import { applyDecorators } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/common/security/password";

/** A password being set: 12 to 128 characters (the staff rules). */
export const NewPasswordField = (description = "12 to 128 characters.") =>
  applyDecorators(
    ApiProperty({ description, example: "not-a-real-password", minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH }),
    IsString(),
    MinLength(MIN_PASSWORD_LENGTH),
    MaxLength(MAX_PASSWORD_LENGTH),
  );

/** A password being checked: any length the API accepts, so a short one is just "wrong". */
export const CurrentPasswordField = (description = "The current password.") =>
  applyDecorators(
    ApiProperty({ description, example: "not-a-real-password", minLength: 1, maxLength: MAX_PASSWORD_LENGTH }),
    IsString(),
    MinLength(1),
    MaxLength(MAX_PASSWORD_LENGTH),
  );

/** A link's token, from the URL fragment. */
export const TokenField = () =>
  applyDecorators(ApiProperty({ description: "The token from the link (`#token=`).", example: "not-a-real-token", minLength: 1, maxLength: 128 }), IsString(), MinLength(1), MaxLength(128));
