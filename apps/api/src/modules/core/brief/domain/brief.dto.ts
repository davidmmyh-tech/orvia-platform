import { ApiProperty, ApiPropertyOptional, type ApiPropertyOptions, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import {
  BRIEF_CAPS,
  BRIEF_CATEGORIES,
  BRIEF_CHANNELS,
  BRIEF_DIALECTS,
  BRIEF_EMOJI,
  BRIEF_GOALS,
  BRIEF_LANGUAGES,
  BRIEF_SEASONS,
  BRIEF_SECTIONS,
  BRIEF_SELLS_VIA,
  BRIEF_TONES,
  type BriefCategory,
  type BriefChannel,
  type BriefDialect,
  type BriefEmoji,
  type BriefGoal,
  type BriefLanguage,
  type BriefSeason,
  type BriefSection,
  type BriefSellsVia,
  type BriefTone,
} from "./brief-rules";

const NOT_BLANK = /\S/;

/** 1. The business. */
export class BriefBusinessDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BRIEF_CAPS.brandName, description: "The brand's name as the team should say it. Null or empty: the workspace's name is used (`brandName` on the brief).", example: "Luna Leather" })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.brandName)
  name?: string | null;

  @ApiProperty({ description: "What they sell, in one line.", example: "Handmade leather bags, made to order", maxLength: BRIEF_CAPS.offer })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.offer)
  offer: string;

  @ApiProperty({ enum: BRIEF_CATEGORIES, enumName: "BriefCategory" })
  @IsIn(BRIEF_CATEGORIES)
  category: BriefCategory;

  @ApiProperty({ enum: BRIEF_SELLS_VIA, enumName: "BriefSellsVia", isArray: true, minItems: 1, description: "Where they sell; at least one." })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(BRIEF_SELLS_VIA, { each: true })
  sellsVia: BriefSellsVia[];

  @ApiProperty({ description: "Where their customers are.", example: "Cairo and Alexandria", maxLength: BRIEF_CAPS.customersIn })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.customersIn)
  customersIn: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BRIEF_CAPS.sendTo, description: "Where a campaign sends people to buy: a store link, a shop address, a marketplace page. Null or empty: the team asks when a campaign needs it.", example: "https://testbusiness1.example/shop" })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.sendTo)
  sendTo?: string | null;
}

/** 3. The audience. */
export class BriefAudienceDto {
  @ApiProperty({ description: "Who buys, in a few words.", example: "Women 25 to 40 who buy gifts", maxLength: BRIEF_CAPS.who })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.who)
  who: string;

  @ApiProperty({ description: "Why they buy, or the problem it solves.", example: "A gift that lasts and looks personal", maxLength: BRIEF_CAPS.why })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.why)
  why: string;

  @ApiProperty({ enum: BRIEF_LANGUAGES, enumName: "BriefLanguage", description: "The language of their content." })
  @IsIn(BRIEF_LANGUAGES)
  language: BriefLanguage;

  @ApiProperty({ enum: BRIEF_DIALECTS, enumName: "BriefDialect", nullable: true, description: "Needed when the content is in Arabic (`ar` or `both`); null for English only." })
  @IsOptional()
  @IsIn(BRIEF_DIALECTS)
  dialect: BriefDialect | null;
}

const words = (description: string): ApiPropertyOptions => ({ description, type: [String], maxItems: BRIEF_CAPS.words, example: ["handmade", "made to order"] });

/** 4. The voice. */
export class BriefVoiceDto {
  @ApiProperty({ enum: BRIEF_TONES, enumName: "BriefTone", isArray: true, minItems: BRIEF_CAPS.tonesMin, maxItems: BRIEF_CAPS.tonesMax })
  @IsArray()
  @ArrayMinSize(BRIEF_CAPS.tonesMin)
  @ArrayMaxSize(BRIEF_CAPS.tonesMax)
  @ArrayUnique()
  @IsIn(BRIEF_TONES, { each: true })
  tones: BriefTone[];

  @ApiProperty(words(`Words to use: up to ${BRIEF_CAPS.words}, ${BRIEF_CAPS.word} characters each.`))
  @IsArray()
  @ArrayMaxSize(BRIEF_CAPS.words)
  @IsString({ each: true })
  @MaxLength(BRIEF_CAPS.word, { each: true })
  wordsToUse: string[];

  @ApiProperty(words(`Words to avoid: up to ${BRIEF_CAPS.words}, ${BRIEF_CAPS.word} characters each.`))
  @IsArray()
  @ArrayMaxSize(BRIEF_CAPS.words)
  @IsString({ each: true })
  @MaxLength(BRIEF_CAPS.word, { each: true })
  wordsToAvoid: string[];

  @ApiProperty({ enum: BRIEF_EMOJI, enumName: "BriefEmoji" })
  @IsIn(BRIEF_EMOJI)
  emoji: BriefEmoji;

  @ApiProperty({ type: String, nullable: true, maxLength: BRIEF_CAPS.sample, description: "A text in their voice, as an example." })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.sample)
  sample: string | null;
}

/** 5. Goals and moments. */
export class BriefGoalsDto {
  @ApiProperty({ enum: BRIEF_GOALS, enumName: "BriefGoal", description: "The main goal now." })
  @IsIn(BRIEF_GOALS)
  mainGoal: BriefGoal;

  @ApiProperty({ enum: BRIEF_SEASONS, enumName: "BriefSeason", isArray: true, description: "The seasons that matter." })
  @IsArray()
  @ArrayUnique()
  @IsIn(BRIEF_SEASONS, { each: true })
  seasons: BriefSeason[];

  @ApiProperty({ type: String, nullable: true, maxLength: BRIEF_CAPS.ownDates, description: "Their own dates.", example: "Our anniversary sale, first week of March" })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.ownDates)
  ownDates: string | null;
}

export class BriefChannelLinkDto {
  @ApiProperty({ enum: BRIEF_CHANNELS, enumName: "BriefChannel" })
  @IsIn(BRIEF_CHANNELS)
  channel: BriefChannel;

  @ApiProperty({ description: "A link or a handle.", example: "@testbusiness1", maxLength: BRIEF_CAPS.handle })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.handle)
  handle: string;
}

/** 6. Channels. */
export class BriefChannelsDto {
  @ApiProperty({ type: [BriefChannelLinkDto], maxItems: BRIEF_CAPS.channels, description: "Each channel once, except `other`." })
  @IsArray()
  @ArrayMaxSize(BRIEF_CAPS.channels)
  @ValidateNested({ each: true })
  @Type(() => BriefChannelLinkDto)
  items: BriefChannelLinkDto[];
}

/** 7. Rules. */
export class BriefRulesDto {
  @ApiProperty({ type: [String], maxItems: BRIEF_CAPS.neverSayItems, description: `Things never to say (claims, prices, names): up to ${BRIEF_CAPS.neverSayItems}, ${BRIEF_CAPS.neverSay} characters each.`, example: ["Never promise next-day delivery"] })
  @IsArray()
  @ArrayMaxSize(BRIEF_CAPS.neverSayItems)
  @IsString({ each: true })
  @MaxLength(BRIEF_CAPS.neverSay, { each: true })
  neverSay: string[];

  @ApiProperty({ type: String, nullable: true, maxLength: BRIEF_CAPS.competitors })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.competitors)
  competitors: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: BRIEF_CAPS.difference, description: "What they do differently." })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.difference)
  difference: string | null;
}

/** 2. A product or service, as sent. */
export class BriefProductInputDto {
  @ApiProperty({ example: "Classic tote", maxLength: BRIEF_CAPS.productName })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.productName)
  name: string;

  @ApiProperty({ example: "A large leather tote for every day", maxLength: BRIEF_CAPS.productText })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.productText)
  description: string;

  @ApiProperty({ description: "What makes it different.", example: "Stitched by hand, with your initials", maxLength: BRIEF_CAPS.productText })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(BRIEF_CAPS.productText)
  difference: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BRIEF_CAPS.priceRange, description: "As they would say it; never invented.", example: "1,200 to 1,800 EGP" })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.priceRange)
  priceRange?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BRIEF_CAPS.link, description: "An http or https link.", example: "https://example.test/classic-tote" })
  @IsOptional()
  @IsString()
  @MaxLength(BRIEF_CAPS.link)
  link?: string | null;

  @ApiProperty({ description: "A key product goes first in what the team reads." })
  @IsBoolean()
  isKey: boolean;
}

export class BriefProductDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  id: string;

  @ApiProperty({ example: "Classic tote" })
  name: string;

  @ApiProperty({ example: "A large leather tote for every day" })
  description: string;

  @ApiProperty({ example: "Stitched by hand, with your initials" })
  difference: string;

  @ApiProperty({ type: String, nullable: true })
  priceRange: string | null;

  @ApiProperty({ type: String, nullable: true })
  link: string | null;

  @ApiProperty()
  isKey: boolean;
}

/** Which sections are done. */
export class BriefCompletionDto {
  @ApiProperty() business: boolean;
  @ApiProperty({ description: "At least one product or service." }) products: boolean;
  @ApiProperty() audience: boolean;
  @ApiProperty() voice: boolean;
  @ApiProperty() goals: boolean;
  @ApiProperty({ description: "At least one channel." }) channels: boolean;
  @ApiProperty() rules: boolean;
}

export const BRIEF_DRAFT_STATES = ["open", "unavailable"] as const;

export class BriefDto {
  @ApiProperty({ type: BriefBusinessDto, nullable: true, description: "Null until first saved; the same for every section." })
  business: BriefBusinessDto | null;

  @ApiProperty({ type: [BriefProductDto], description: "Oldest first." })
  products: BriefProductDto[];

  @ApiProperty({ type: BriefAudienceDto, nullable: true })
  audience: BriefAudienceDto | null;

  @ApiProperty({ type: BriefVoiceDto, nullable: true })
  voice: BriefVoiceDto | null;

  @ApiProperty({ type: BriefGoalsDto, nullable: true })
  goals: BriefGoalsDto | null;

  @ApiProperty({ type: BriefChannelsDto, nullable: true })
  channels: BriefChannelsDto | null;

  @ApiProperty({ type: BriefRulesDto, nullable: true })
  rules: BriefRulesDto | null;

  @ApiProperty({ description: "The brand's name the team is told: the one saved in the business section, else the workspace's name.", example: "Luna Leather" })
  brandName: string;

  @ApiProperty({ type: BriefCompletionDto })
  done: BriefCompletionDto;

  @ApiProperty({ description: "The required sections (business, products, audience, voice) are all done: the team can be given work." })
  ready: boolean;

  @ApiProperty({ description: "The caller may edit: the account's owner and admins." })
  canEdit: boolean;

  @ApiProperty({ enum: BRIEF_DRAFT_STATES, enumName: "BriefDraftState", description: "Whether the shortcut can run now. `unavailable`: AI is off for the moment; the sections are still filled in by hand." })
  draft: (typeof BRIEF_DRAFT_STATES)[number];

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When anything in the brief last changed." })
  updatedAt: Date | null;
}

export class DraftBriefDto {
  @ApiProperty({ description: "The business in the person's own words, any language.", minLength: 20, maxLength: 1500, example: "We make leather bags by hand in Cairo and sell them on Instagram to women who want a gift that lasts." })
  @IsString()
  @Matches(NOT_BLANK)
  @MaxLength(1500)
  text: string;

  @ApiPropertyOptional({ description: "Fill again: the sections that come back whole also replace what the brief has. The products, the link people are sent to, the sample of the voice and the business's own dates are kept.", default: false })
  @IsOptional()
  @IsBoolean()
  replace?: boolean;
}

export class BriefBusinessDraftDto extends PartialType(BriefBusinessDto) {}
export class BriefAudienceDraftDto extends PartialType(BriefAudienceDto) {}
export class BriefVoiceDraftDto extends PartialType(BriefVoiceDto) {}
export class BriefGoalsDraftDto extends PartialType(BriefGoalsDto) {}
export class BriefRulesDraftDto extends PartialType(BriefRulesDto) {}
export class BriefProductDraftDto extends PartialType(BriefProductInputDto) {}

/**
 * What the shortcut found and could not save as it is: each section holds only the fields it
 * found, within the brief's caps and lists, for the person to complete and save. What was whole
 * is already in the brief and named in `filled`.
 */
export class BriefDraftDto {
  @ApiProperty({ type: BriefBusinessDraftDto, nullable: true, description: "Null when nothing was found; the same for every section." })
  business: BriefBusinessDraftDto | null;

  @ApiProperty({ type: [BriefProductDraftDto], description: "Up to 5, each with a name." })
  products: BriefProductDraftDto[];

  @ApiProperty({ type: BriefAudienceDraftDto, nullable: true })
  audience: BriefAudienceDraftDto | null;

  @ApiProperty({ type: BriefVoiceDraftDto, nullable: true })
  voice: BriefVoiceDraftDto | null;

  @ApiProperty({ type: BriefGoalsDraftDto, nullable: true })
  goals: BriefGoalsDraftDto | null;

  @ApiProperty({ type: BriefRulesDraftDto, nullable: true })
  rules: BriefRulesDraftDto | null;

  @ApiProperty({ enum: BRIEF_SECTIONS, enumName: "BriefSectionName", isArray: true, description: "The sections saved into the brief as drafted: those that were still empty and came back whole (`products`: the brief had none). They are null or left out above; read the brief again for them.", example: ["business", "audience"] })
  filled: BriefSection[];

  @ApiProperty({ description: "The credits the draft used.", example: 2 })
  credits: number;
}
