/** A store's site as the stores app draws it (docs/features/sites/templates.md). */
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, getSchemaPath } from "@nestjs/swagger";
import { STORE_LANGUAGES, type StoreLanguage } from "./sites.dto";

class StoreLogoDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true })
  main!: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "For dark backgrounds." })
  dark!: string | null;
}

class StoreColorsDto {
  @ApiProperty({ type: String, nullable: true, example: "#0A7F5B" })
  main!: string | null;

  @ApiProperty({ type: String, nullable: true })
  accent!: string | null;

  @ApiProperty({ type: String, nullable: true })
  background!: string | null;

  @ApiProperty({ type: String, nullable: true })
  text!: string | null;
}

class StoreFontsDto {
  @ApiProperty({ type: String, nullable: true })
  heading!: string | null;

  @ApiProperty({ type: String, nullable: true })
  body!: string | null;
}

class StoreChannelDto {
  @ApiProperty({ example: "instagram" })
  channel!: string;

  @ApiProperty()
  handle!: string;
}

/** `StoreFacts` of `@orvistra/templates`: what is true of the store whatever its template. */
export class StoreFactsDto {
  @ApiProperty({ description: "The brand's name as the brief says it, or the workspace's name." })
  name!: string;

  @ApiProperty({ type: String, nullable: true, description: "What the business sells, in the brief's words." })
  offer!: string | null;

  @ApiProperty({ type: StoreLogoDto, description: "The brand kit's logo files." })
  logo!: StoreLogoDto;

  @ApiProperty({ type: StoreColorsDto, description: "The brand kit's first colour of each role." })
  colors!: StoreColorsDto;

  @ApiProperty({ type: StoreFontsDto })
  fonts!: StoreFontsDto;

  @ApiProperty({ type: [StoreChannelDto], description: "Where the business is found, from the brief." })
  channels!: StoreChannelDto[];

  @ApiProperty({ example: "EG" })
  country!: string;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", isArray: true })
  languages!: StoreLanguage[];

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage" })
  defaultLanguage!: StoreLanguage;

}

class StorePictureCopiesDto {
  @ApiProperty({ example: "v1", description: "Part of each copy's address: another version is another address, so a copy may be kept for good." })
  version!: string;

  @ApiProperty({ type: [String], example: ["320.webp", "640.webp", "icon-180.png", "share.jpg"], description: "The copies that exist: `{width}.webp` at each width made, and for the store's main logo `icon-{size}.png` and `share.jpg`." })
  names!: string[];
}

export class StorePictureDto {
  @ApiProperty({ type: Number, nullable: true })
  width!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  height!: number | null;

  @ApiPropertyOptional({
    type: () => StorePictureCopiesDto,
    nullable: true,
    description: "The picture's public copies, when the store is public and they are made: the sites app serves them from the storage's public folder at `stores/{storeId}/{fileId}/{version}/{name}`, with no call here. Null or absent: the picture is asked for through `storefront_picture`.",
  })
  copies?: StorePictureCopiesDto | null;
}

// Named only inside a map, so the spec would not carry it without this.
@ApiExtraModels(StorePictureDto)
export class StoreSiteDto {
  @ApiProperty({ example: "essential", description: "The template's key in `@orvistra/templates`." })
  template!: string;

  @ApiProperty({ description: "The version of the template's schema `settings` are in: always its current one." })
  version!: number;

  @ApiProperty({ type: Object, additionalProperties: true, description: "The template's own settings, whole and checked: saved ones brought forward, or its defaults. Their shape belongs to the template." })
  settings!: Record<string, unknown>;

  @ApiProperty({ type: StoreFactsDto })
  facts!: StoreFactsDto;

  @ApiProperty({
    type: Object,
    additionalProperties: { $ref: getSchemaPath(StorePictureDto) },
    description: "The pictures this store's pages may show, by file id: its logos and the pictures its settings name, where the file still exists. Only these can be asked for.",
  })
  pictures!: Record<string, StorePictureDto>;

  @ApiProperty({ type: [String], format: "uuid", description: "The 3D models this store's pages may show, by file id: those its settings name (a template's model settings) that are still ready GLB files of the workspace. Only these can be asked for." })
  models!: string[];

  @ApiProperty({ format: "date-time", description: "When the store or its site's settings last changed: what its sitemap says of every page." })
  updatedAt!: string;
}
