import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";
import { MAX_PASSWORD_LENGTH } from "../../../../../common/security/password";

/** Lengths are checked loosely here: a wrong-format username must still look like a wrong password. */
export class StaffLoginDto {
  @ApiProperty({ description: "Sign-in name, any case.", example: "test-editor-1", minLength: 1, maxLength: 64 })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  username: string;

  @ApiProperty({ description: "The password an admin gave you.", example: "not-a-real-password", minLength: 1, maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
