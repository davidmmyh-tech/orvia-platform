/** What the dashboard sends and reads for a store's custom pages (docs/features/sites/custom-pages.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PAGE_BOUNDS } from "@orvistra/templates";
import { Type } from "class-transformer";
import { IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from "class-validator";
import { REMOVED_KINDS } from "./page-cleaner";
import { PAGE_LIMITS } from "./page-rules";

export const PAGE_KINDS = ["campaign", "extra"] as const;
export const PAGE_STATES = ["draft", "public", "changed"] as const;
export const PAGE_LANGUAGES = ["en", "ar"] as const;
type PageLanguage = (typeof PAGE_LANGUAGES)[number];

export class PageTextDto {
  @ApiProperty({ description: "Empty where not written." })
  en!: string;

  @ApiProperty({ description: "Empty where not written." })
  ar!: string;
}

class PageTitleInputDto {
  @ApiPropertyOptional({ maxLength: PAGE_LIMITS.title })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMITS.title)
  en?: string;

  @ApiPropertyOptional({ maxLength: PAGE_LIMITS.title })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMITS.title)
  ar?: string;
}

class PageDescriptionInputDto {
  @ApiPropertyOptional({ maxLength: PAGE_LIMITS.description })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMITS.description)
  en?: string;

  @ApiPropertyOptional({ maxLength: PAGE_LIMITS.description })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMITS.description)
  ar?: string;
}

export class CreateStorePageDto {
  @ApiProperty({ enum: PAGE_KINDS, enumName: "StorePageKind", description: "`campaign`: a campaign's landing page. `extra`: any other page (a story, a size guide)." })
  @IsIn(PAGE_KINDS)
  kind!: (typeof PAGE_KINDS)[number];

  @ApiPropertyOptional({ type: String, format: "uuid", description: "Required for `campaign`, and only there: a campaign of this workspace." })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiProperty({ type: PageTitleInputDto, description: "In one language at least." })
  @IsDefined()
  @ValidateNested()
  @Type(() => PageTitleInputDto)
  title!: PageTitleInputDto;
}

export class SaveStorePageDto {
  @ApiPropertyOptional({ type: PageTitleInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageTitleInputDto)
  title?: PageTitleInputDto;

  @ApiPropertyOptional({ type: PageDescriptionInputDto, description: "What a search engine and a shared link say of the page. Empty: the store's own." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageDescriptionInputDto)
  description?: PageDescriptionInputDto;

  @ApiPropertyOptional({ maxLength: PAGE_LIMITS.slug, description: "Its address after `/pages/`: lowercase letters, digits and hyphens. Fixed once the page has been public." })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMITS.slug)
  slug?: string;

  @ApiPropertyOptional({ description: `In the store's menu while it is public. At most ${String(PAGE_LIMITS.inMenu)} pages.` })
  @IsOptional()
  @IsBoolean()
  inMenu?: boolean;

  @ApiPropertyOptional({ description: "Whether search engines may list it." })
  @IsOptional()
  @IsBoolean()
  listed?: boolean;
}

export class SavePageDraftDto {
  @ApiProperty({ enum: PAGE_LANGUAGES, description: "The language written; the other is not touched." })
  @IsIn(PAGE_LANGUAGES)
  language!: PageLanguage;

  @ApiProperty({ description: "The `revision` this was made from." })
  @IsInt()
  @Min(0)
  revision!: number;

  // The bounds are the cleaner's, which answers its own rule (`too_long`).
  @ApiProperty({ description: `At most ${String(PAGE_BOUNDS.html)} letters. Cleaned by a list of what is allowed before anything is stored.` })
  @IsString()
  html!: string;

  @ApiProperty({ description: `At most ${String(PAGE_BOUNDS.css)} letters.` })
  @IsString()
  css!: string;
}

export class PublishStorePageDto {
  @ApiProperty({ description: "The `revision` the person looked at when they approved the page." })
  @IsInt()
  @Min(0)
  revision!: number;
}

export class StorePageSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: PAGE_KINDS, enumName: "StorePageKind" })
  kind!: (typeof PAGE_KINDS)[number];

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null for an extra page, and once its campaign is deleted." })
  campaignId!: string | null;

  @ApiProperty({ type: PageTextDto })
  title!: PageTextDto;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ enum: PAGE_STATES, enumName: "StorePageState", description: "`changed`: public, with edits visitors do not see until it is published again." })
  state!: (typeof PAGE_STATES)[number];

  @ApiProperty()
  inMenu!: boolean;

  @ApiProperty()
  listed!: boolean;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class StorePagesDto {
  @ApiProperty({ type: [StorePageSummaryDto], description: "Newest first." })
  items!: StorePageSummaryDto[];

  @ApiProperty({ description: "Whether the store may have one more." })
  canAdd!: boolean;

  @ApiProperty({ description: "How many pages the team wrote wait to be published: never public, and written by the Web designer (asked from the editor and not put back, or by a campaign's task whose draft was approved).", example: 1 })
  teamDrafts!: number;

  @ApiProperty({ description: "Whether the caller may change pages (the owner and admins)." })
  canEdit!: boolean;
}

export class PageSourceDto {
  @ApiProperty({ description: "The draft as the editor opens it." })
  html!: string;

  @ApiProperty()
  css!: string;
}

class PageSourcesDto {
  @ApiProperty({ type: PageSourceDto, nullable: true })
  en!: PageSourceDto | null;

  @ApiProperty({ type: PageSourceDto, nullable: true })
  ar!: PageSourceDto | null;
}

export class StorePageDto extends StorePageSummaryDto {
  @ApiProperty({ type: PageTextDto })
  description!: PageTextDto;

  @ApiProperty({ description: "False once the page has been public: links to it exist." })
  slugOpen!: boolean;

  @ApiProperty({ type: PageSourcesDto, description: "The draft, per language; null where nothing is written. A page with only the default language shows it in both." })
  draft!: PageSourcesDto;

  @ApiProperty({ description: "Goes up with each save of the draft." })
  revision!: number;

  @ApiProperty({ enum: ["title", "body"], isArray: true, description: "What it still needs, in the store's default language, before it can be published." })
  missing!: Array<"title" | "body">;

  @ApiProperty({ description: "Whether the caller may change it (the owner and admins)." })
  canEdit!: boolean;
}

export class PageRemovedDto {
  @ApiProperty({ enum: REMOVED_KINDS, enumName: "PageRemovedKind" })
  kind!: (typeof REMOVED_KINDS)[number];

  @ApiProperty({ description: "What it was: an element's name, a link, a style." })
  name!: string;
}

export class SavedPageDraftDto {
  @ApiProperty()
  revision!: number;

  @ApiProperty({ enum: PAGE_STATES, enumName: "StorePageState" })
  state!: (typeof PAGE_STATES)[number];

  @ApiProperty({ type: [PageRemovedDto], description: "What a page may not have and was left out." })
  removed!: PageRemovedDto[];

  @ApiProperty({ type: PageSourceDto, description: "The draft as it was stored." })
  source!: PageSourceDto;

  @ApiProperty({ enum: ["title", "body"], isArray: true })
  missing!: Array<"title" | "body">;
}
