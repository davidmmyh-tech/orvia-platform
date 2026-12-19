import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { Locale } from "@/generated/prisma/enums";
import { TokenField } from "@/modules/core/auth/auth.module";
import { WorkspaceRefDto } from "@/modules/core/accounts/accounts.module";

export class InviteTokenDto {
  @TokenField()
  token: string;
}

export class InvitePreviewDto {
  @ApiProperty({ description: "The invited email: the person joins as this email.", example: "member@example.test" })
  email: string;

  @ApiProperty({ nullable: true, type: String, description: "Who sent it; null once they left the account.", example: "Test Owner" })
  invitedByName: string | null;

  @ApiProperty({ type: [WorkspaceRefDto], description: "The workspaces they open once they join." })
  workspaces: WorkspaceRefDto[];

  @ApiProperty({ description: "True when this email already has an Orvistra user: they join with its password. False: they choose a name and password." })
  hasUser: boolean;
}

/**
 * New person: name, password and language. Existing user: their password, or nothing when the
 * request is already signed in as them.
 */
export class AcceptInviteDto extends InviteTokenDto {
  @ApiPropertyOptional({ description: "A new person's name.", example: "Test Member", minLength: 1, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  @Matches(/\S/)
  name?: string;

  @ApiPropertyOptional({ description: "A new person: the password to set (12 to 128 characters). Existing user: their password.", example: "not-a-real-password", maxLength: 128 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({ description: "A new person's language: the page's.", enum: Locale, enumName: "Locale", example: "en" })
  @IsOptional()
  @IsIn(Object.values(Locale))
  locale?: Locale;
}

export class AcceptedInviteDto {
  @ApiProperty({ format: "uuid", description: "The first workspace the invite gives, to open next." })
  workspaceId: string;
}
