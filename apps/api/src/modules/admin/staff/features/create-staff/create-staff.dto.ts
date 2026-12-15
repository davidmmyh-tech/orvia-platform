/**
 * What creating a staff account takes, and the answer that carries the generated password once
 * (staff-login.md).
 */
import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEnum, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { StaffRole } from "@/generated/prisma/enums";
import { normalizeUsername, USERNAME_PATTERN } from "@/modules/admin/auth/auth.module";
import { OptionalPasswordField } from "../../domain/password-field";
import { GeneratedPasswordDto, StaffAccountDto } from "../../domain/staff-account.dto";

export class CreateStaffDto {
  @ApiProperty({ description: "3-32 of a-z 0-9 . _ -; stored lowercase.", example: "test-editor-1", pattern: USERNAME_PATTERN.source })
  @Transform(({ value }) => (typeof value === "string" ? normalizeUsername(value) : value))
  @IsString()
  @Matches(USERNAME_PATTERN)
  username: string;

  @ApiProperty({ description: "Name shown in the admin.", example: "Test Editor", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName: string;

  @ApiProperty({ enum: StaffRole, enumName: "StaffRole", example: "editor" })
  @IsEnum(StaffRole)
  role: StaffRole;

  @OptionalPasswordField()
  password?: string;
}

export class CreatedStaffDto extends GeneratedPasswordDto {
  @ApiProperty({ type: StaffAccountDto })
  account: StaffAccountDto;
}
