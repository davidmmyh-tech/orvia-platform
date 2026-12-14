import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";
import { CurrentPasswordField } from "@/modules/core/auth/auth.module";

/** Checked loosely: a malformed email must still look like a wrong password. */
export class SignInDto {
  @ApiProperty({ description: "Any case.", example: "owner@example.test", minLength: 1, maxLength: 254 })
  @IsString()
  @MinLength(1)
  @MaxLength(254)
  email: string;

  @CurrentPasswordField("Your password.")
  password: string;
}
