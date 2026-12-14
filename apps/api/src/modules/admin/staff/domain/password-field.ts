import { applyDecorators } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/modules/admin/auth/auth.module";

/** Optional password chosen by the admin; empty means the API generates one. */
export const OptionalPasswordField = () =>
  applyDecorators(
    ApiPropertyOptional({
      description: `Chosen by the admin, ${MIN_PASSWORD_LENGTH}+ characters. Leave out to get a generated one, shown once.`,
      example: "not-a-real-password",
      minLength: MIN_PASSWORD_LENGTH,
      maxLength: MAX_PASSWORD_LENGTH,
    }),
    IsOptional(),
    IsString(),
    MinLength(MIN_PASSWORD_LENGTH),
    MaxLength(MAX_PASSWORD_LENGTH),
  );
