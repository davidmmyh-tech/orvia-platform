/**
 * What first-time setup takes and answers: whether setup is open, closed or done, and the first
 * admin's details with the setup token (first-time-setup.md).
 */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/common/security/password";
import { normalizeUsername, USERNAME_PATTERN } from "../../domain/username";

export const SetupStatus = { open: "open", closed: "closed", done: "done" } as const;
export type SetupStatus = (typeof SetupStatus)[keyof typeof SetupStatus];

export class SetupStatusDto {
  @ApiProperty({
    enum: SetupStatus,
    enumName: "SetupStatus",
    description:
      "`open`: no staff yet, setup can run. `closed`: no staff yet, but this server has no SETUP_TOKEN (use staff:create). `done`: staff exist; setup is over for good.",
    example: "open",
  })
  status: SetupStatus;

  @ApiProperty({ description: "True on servers: the setup token must be sent. False locally.", example: false })
  tokenRequired: boolean;
}

export class FirstSetupDto {
  @ApiPropertyOptional({ description: "The server's SETUP_TOKEN. Required when tokenRequired is true.", maxLength: 256 })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  setupToken?: string;

  @ApiProperty({ description: "3-32 of a-z 0-9 . _ -; stored lowercase.", example: "owner", pattern: USERNAME_PATTERN.source })
  @Transform(({ value }) => (typeof value === "string" ? normalizeUsername(value) : value))
  @IsString()
  @Matches(USERNAME_PATTERN)
  username: string;

  @ApiProperty({ description: "Name shown in the admin.", example: "Owner Name", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName: string;

  @ApiProperty({
    description: `The owner's own password, ${MIN_PASSWORD_LENGTH}+ characters.`,
    example: "not-a-real-password",
    minLength: MIN_PASSWORD_LENGTH,
    maxLength: MAX_PASSWORD_LENGTH,
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
