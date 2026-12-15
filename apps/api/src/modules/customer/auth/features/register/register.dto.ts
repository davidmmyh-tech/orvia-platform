/** What sign-up takes, and the body of the routes that take only an email (sign-up-and-sign-in.md). */
import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsIn, IsISO31661Alpha2, IsString, MaxLength, MinLength } from "class-validator";
import { Locale } from "@/generated/prisma/enums";
import { NewPasswordField } from "@/modules/core/auth/auth.module";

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

  @NewPasswordField()
  password: string;

  @ApiProperty({ description: "The business name: your first workspace.", example: "Test Business 1", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  businessName: string;

  @ApiProperty({ description: "Billing country, ISO 3166-1 alpha-2. Fixed after sign-up; EG pays in EGP, others in USD.", example: "EG" })
  @IsISO31661Alpha2()
  country: string;

  @ApiProperty({ description: "The language the page is in; emails use it.", enum: Locale, enumName: "Locale", example: "en" })
  @IsIn(Object.values(Locale))
  locale: Locale;
}

export class EmailOnlyDto {
  @ApiProperty({ description: "Any case.", example: "owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email: string;
}
