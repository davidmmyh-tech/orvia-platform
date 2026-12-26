/** What sign-up takes, and the body of the routes that take only an email (sign-up-and-sign-in.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";
import { Locale } from "@/generated/prisma/enums";
import { NewPasswordField, PersonPhoneField } from "@/modules/core/auth/auth.module";
import { PlanChoiceDto } from "@/modules/core/packages/packages.module";

export class RegisterDto {
  @ApiProperty({ description: "Your name.", example: "Test Owner", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @ApiProperty({ description: "Any case; stored lowercase.", example: "owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @PersonPhoneField()
  phone?: string | null;

  @NewPasswordField()
  password: string;

  @ApiProperty({ description: "The business name: your first workspace.", example: "Test Business 1", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  businessName: string;

  @ApiProperty({ description: "The language the page is in; emails use it.", enum: Locale, enumName: "Locale", example: "en" })
  @IsIn(Object.values(Locale))
  locale: Locale;

  @ApiPropertyOptional({ type: PlanChoiceDto, description: "The package and period chosen on the landing: once the link is opened, the dashboard opens paying for them. Not checked against what is on sale; the plans page is." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanChoiceDto)
  plan?: PlanChoiceDto;
}

export class EmailOnlyDto {
  @ApiProperty({ description: "Any case.", example: "owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email: string;
}
