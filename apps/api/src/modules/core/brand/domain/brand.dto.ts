import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsString, MaxLength, ValidateIf } from "class-validator";
import { BrandColorRole } from "@/generated/prisma/enums";
import { BRAND_CAPS, COLOR_ROLES } from "./brand-rules";

const given = (_: unknown, value: unknown) => value !== null && value !== undefined;

export class BrandColorInputDto {
  @ApiProperty({ description: "A hex colour: `#RRGGBB` or `#RGB`, with or without the `#`. Stored as `#RRGGBB`.", example: "#1A2B3C" })
  @IsString()
  @MaxLength(9)
  hex: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BRAND_CAPS.colorName, example: "Deep navy" })
  @ValidateIf(given)
  @IsString()
  @MaxLength(BRAND_CAPS.colorName)
  name?: string | null;

  @ApiPropertyOptional({ enum: BrandColorRole, enumName: "BrandColorRole", nullable: true, description: "What it is for. Only colours with a role reach the team's brief." })
  @ValidateIf(given)
  @IsIn(COLOR_ROLES)
  role?: BrandColorRole | null;
}

export class BrandColorDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "#1A2B3C" }) hex: string;
  @ApiProperty({ type: String, nullable: true, example: "Deep navy" }) name: string | null;
  @ApiProperty({ enum: BrandColorRole, enumName: "BrandColorRole", nullable: true }) role: BrandColorRole | null;
}

export class BrandFontsDto {
  @ApiProperty({ type: String, nullable: true, maxLength: BRAND_CAPS.fontName, description: "The heading font's name: one of `fontChoices`, or another font's name. Null: not chosen.", example: "Cairo" })
  @ValidateIf(given)
  @IsString()
  @MaxLength(BRAND_CAPS.fontName)
  heading: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: BRAND_CAPS.fontName, description: "The body font's name, as `heading`.", example: "Tajawal" })
  @ValidateIf(given)
  @IsString()
  @MaxLength(BRAND_CAPS.fontName)
  body: string | null;
}

/** Colours and fonts, as the core service gives them; the route adds the logos. */
export class BrandKitDto {
  @ApiProperty({ type: [BrandColorDto], description: "Oldest first." }) colors: BrandColorDto[];
  @ApiProperty({ type: BrandFontsDto }) fonts: BrandFontsDto;
  @ApiProperty({ type: [String], description: "Fonts offered by name: each covers Arabic and English." }) fontChoices: string[];
}
