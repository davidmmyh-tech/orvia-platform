/** What the API takes and answers for a store's catalog (docs/features/commerce/catalog.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { BUYER_ANSWER_DEFAULT, BUYER_ANSWER_MAX, BUYER_LABEL_MAX, MAX_BUYER_FIELDS, MAX_CHOICES, MAX_SECTIONS, MAX_SPECS, SECTION_TITLE_MAX, SPEC_NAME_MAX, SPEC_TEXT_MAX } from "./catalog-rules";
import { SPEC_TYPES, type SpecType } from "./spec-rules";
import { ALT_MAX, CATEGORY_NAME_MAX, DESCRIPTION_MAX, MAX_CATEGORIES, MAX_OPTIONS, MAX_PICTURES, MAX_VALUES, MONEY_MAX, OPTION_NAME_MAX, SKU_MAX, SLUG_MAX, STOCK_MAX, TITLE_MAX, VALUE_LABEL_MAX } from "./catalog-rules";
import { PRODUCT_MISSING, PRODUCT_STATES, type ProductMissing, type ProductState } from "./product-rules";

export const PRODUCT_TYPES = ["physical"] as const;
/** What a list can be narrowed to: a state, or the archive. */
export const PRODUCT_FILTERS = [...PRODUCT_STATES, "archived"] as const;
export type ProductFilter = (typeof PRODUCT_FILTERS)[number];

const money = { type: Number, nullable: true, description: "In the store's currency, whole minor units (10000 is 100.00 where the currency has two digits)." } as const;

// ---- Texts ----

export class LocalTextDto {
  @ApiProperty({ description: "Empty where not written." })
  en!: string;

  @ApiProperty({ description: "Empty where not written." })
  ar!: string;
}

/** A text as a person sends it: a language left out keeps what it had. Each use bounds its own length. */
export const textInput = (max: number) => {
  class TextInput {
    @ApiPropertyOptional({ maxLength: max })
    @IsOptional()
    @IsString()
    @MaxLength(max)
    en?: string;

    @ApiPropertyOptional({ maxLength: max })
    @IsOptional()
    @IsString()
    @MaxLength(max)
    ar?: string;
  }
  return TextInput;
};
export class TitleInputDto extends textInput(TITLE_MAX) {}
export class DescriptionInputDto extends textInput(DESCRIPTION_MAX) {}
export class OptionNameInputDto extends textInput(OPTION_NAME_MAX) {}
export class ValueLabelInputDto extends textInput(VALUE_LABEL_MAX) {}
export class CategoryNameInputDto extends textInput(CATEGORY_NAME_MAX) {}
export class AltInputDto extends textInput(ALT_MAX) {}

// ---- The catalog's settings ----

export class CatalogDto {
  @ApiProperty({ type: String, nullable: true, example: "EGP", description: "The one currency the store's prices are in (ISO 4217). Null until chosen." })
  currency!: string | null;

  @ApiProperty({ description: "How many digits follow the point in this currency; 2 while none is chosen." })
  minorUnits!: number;

  @ApiProperty({ example: "EGP", description: "The currency to offer first, from the store's country." })
  suggestedCurrency!: string;

  @ApiProperty({ description: "Whether the currency can still be changed: not once a product has a price." })
  currencyOpen!: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "At or under this many, a variant's stock is low. Null: nothing is." })
  lowStock!: number | null;

  @ApiProperty({ description: "In a store with two languages: a product needs its title in both before it is ready. False: in one." })
  textInAll!: boolean;

  @ApiProperty({ enum: ["en", "ar"], isArray: true, description: "The store's languages, its default first." })
  languages!: Array<"en" | "ar">;

  @ApiProperty({ description: "Whether the caller may change these settings (the owner and admins)." })
  canManage!: boolean;

  @ApiProperty({ description: "Products that are not archived." })
  products!: number;
}

export class SaveCatalogDto {
  @ApiPropertyOptional({ example: "EGP", description: "ISO 4217. Refused (`currency: fixed`) once a product has a price." })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: STOCK_MAX })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(STOCK_MAX)
  lowStock?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  textInAll?: boolean;
}

// ---- A product ----

export class ProductOptionValueDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;
}

export class ProductOptionDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: [ProductOptionValueDto] })
  values!: ProductOptionValueDto[];
}

export class VariantValueDto {
  @ApiProperty({ format: "uuid" })
  optionId!: string;

  @ApiProperty({ format: "uuid" })
  valueId!: string;
}

export class ProductVariantDto {
  @ApiProperty({ format: "uuid", description: "The variant for good: a new name, order or language of its values changes neither it nor its stock." })
  id!: string;

  @ApiProperty({ type: [VariantValueDto], description: "Its value for each of the product's options. Empty on a product with no options." })
  values!: VariantValueDto[];

  @ApiProperty({ type: String, nullable: true })
  sku!: string | null;

  @ApiProperty(money)
  price!: number | null;

  @ApiProperty({ ...money, description: "A lower price it sells at now; `price` is then shown crossed out." })
  salePrice!: number | null;

  @ApiProperty({ ...money, description: "What making it costs. The merchant's own: never on the store." })
  cost!: number | null;

  @ApiProperty({ ...money, description: "What is kept from one unit: the price it sells at minus the cost. Null where no cost or no price was given." })
  keeps!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Null: not counted yet." })
  stock!: number | null;

  @ApiProperty({ description: "Its stock is at or under the store's low-stock number." })
  low!: boolean;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "A picture of its own, one of the product's." })
  pictureFileId!: string | null;
}

export class ProductPictureDto {
  @ApiProperty({ format: "uuid", description: "A file of the workspace." })
  fileId!: string;

  @ApiProperty({ type: LocalTextDto })
  alt!: LocalTextDto;
}

export class ProductDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: PRODUCT_TYPES, enumName: "ProductType" })
  type!: (typeof PRODUCT_TYPES)[number];

  @ApiProperty({ description: "Its part of its address in the store." })
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto })
  description!: LocalTextDto;

  @ApiProperty()
  featured!: boolean;

  @ApiProperty({ enum: PRODUCT_STATES, enumName: "ProductState", description: "`draft`: something is missing. `ready`: nothing is, and it is not on the store. `published`: on the store." })
  state!: ProductState;

  @ApiProperty({ enum: PRODUCT_MISSING, enumName: "ProductMissing", isArray: true, description: "What stands between it and `ready`." })
  missing!: ProductMissing[];

  @ApiProperty({ description: "Out of the store and the lists, kept for the orders that name it." })
  archived!: boolean;

  @ApiProperty({ type: [ProductOptionDto] })
  options!: ProductOptionDto[];

  @ApiProperty({ type: [ProductVariantDto], description: "The combinations that exist, in order. One with no values on a product with no options." })
  variants!: ProductVariantDto[];

  @ApiProperty({ type: [ProductPictureDto], description: "In order: the first is the cover." })
  pictures!: ProductPictureDto[];

  @ApiProperty({ type: [String], format: "uuid" })
  categoryIds!: string[];

  @ApiProperty({ type: () => [SpecValueDto], description: "What it states for the store's specs, in their order. A spec it does not state is not here." })
  specs!: SpecValueDto[];

  @ApiProperty({ type: () => [BuyerFieldDto], description: "What a shopper is asked when adding it to the cart." })
  buyerFields!: BuyerFieldDto[];

  @ApiProperty({ type: () => [ProductSectionDto], description: "Its formatted sections, in the order its page shows them." })
  sections!: ProductSectionDto[];

  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt!: string;
}

export class ProductSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ enum: PRODUCT_STATES, enumName: "ProductState" })
  state!: ProductState;

  @ApiProperty({ enum: PRODUCT_MISSING, enumName: "ProductMissing", isArray: true })
  missing!: ProductMissing[];

  @ApiProperty()
  archived!: boolean;

  @ApiProperty()
  featured!: boolean;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its first picture." })
  coverFileId!: string | null;

  @ApiProperty({ ...money, description: "The lowest price it sells at among its variants. Null: none has a price." })
  priceFrom!: number | null;

  @ApiProperty({ ...money, description: "The highest." })
  priceTo!: number | null;

  @ApiProperty({ description: "How many combinations it has." })
  variants!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Its variants' stock together. Null while one is not counted." })
  stock!: number | null;

  @ApiProperty({ description: "One of its variants is at or under the store's low-stock number." })
  low!: boolean;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt!: string;
}

export class ProductsPageDto {
  @ApiProperty({ type: [ProductSummaryDto] })
  items!: ProductSummaryDto[];

  @ApiProperty({ type: String, nullable: true, description: "Pass as `cursor` for the next page. Null: this is the last." })
  nextCursor!: string | null;
}

export class ListProductsDto {
  @ApiPropertyOptional({ enum: PRODUCT_FILTERS, description: "Left out: every product that is not archived." })
  @IsOptional()
  @IsIn(PRODUCT_FILTERS)
  filter?: ProductFilter;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: "`true`: only products with a variant low on stock." })
  @IsOptional()
  @IsIn(["true", "false"])
  low?: "true" | "false";

  @ApiPropertyOptional({ maxLength: 80, description: "Part of a title in either language, or of a SKU." })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class CreateProductDto {
  @ApiProperty({ type: TitleInputDto, description: "In at least one language." })
  @ValidateNested()
  @Type(() => TitleInputDto)
  title!: TitleInputDto;

  @ApiPropertyOptional({ format: "uuid", description: "A product of the brief to start from: its name and description are copied once, and each is edited on its own after." })
  @IsOptional()
  @IsUUID()
  fromBriefProductId?: string;
}

export class PictureInputDto {
  @ApiProperty({ format: "uuid", description: "A ready picture of the workspace." })
  @IsUUID()
  fileId!: string;

  @ApiPropertyOptional({ type: AltInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AltInputDto)
  alt?: AltInputDto;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ type: TitleInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TitleInputDto)
  title?: TitleInputDto;

  @ApiPropertyOptional({ type: DescriptionInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DescriptionInputDto)
  description?: DescriptionInputDto;

  @ApiPropertyOptional({ maxLength: SLUG_MAX, description: "Lowercase letters, digits and single hyphens. Refused (`slug: taken`) when another product of the store has it." })
  @IsOptional()
  @IsString()
  @MaxLength(SLUG_MAX)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ type: [PictureInputDto], maxItems: MAX_PICTURES, description: "All of its pictures, in order: the first is the cover. A picture left out is taken off the product (the file stays)." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PICTURES)
  @ValidateNested({ each: true })
  @Type(() => PictureInputDto)
  pictures?: PictureInputDto[];

  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: MAX_CATEGORIES, description: "All of its categories." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CATEGORIES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  categoryIds?: string[];
}

// ---- Options and variants ----

export class OptionValueInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "A value the option has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ type: ValueLabelInputDto })
  @ValidateNested()
  @Type(() => ValueLabelInputDto)
  label!: ValueLabelInputDto;
}

export class OptionInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "An option the product has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ type: OptionNameInputDto })
  @ValidateNested()
  @Type(() => OptionNameInputDto)
  name!: OptionNameInputDto;

  @ApiProperty({ type: [OptionValueInputDto], maxItems: MAX_VALUES })
  @IsArray()
  @ArrayMaxSize(MAX_VALUES)
  @ValidateNested({ each: true })
  @Type(() => OptionValueInputDto)
  values!: OptionValueInputDto[];
}

export class SaveOptionsDto {
  @ApiProperty({ type: [OptionInputDto], maxItems: MAX_OPTIONS, description: "All of the product's options, in order. One left out is removed." })
  @IsArray()
  @ArrayMaxSize(MAX_OPTIONS)
  @ValidateNested({ each: true })
  @Type(() => OptionInputDto)
  options!: OptionInputDto[];

  @ApiPropertyOptional({ description: "Also make every combination that does not exist yet, with the first variant's prices and no stock number." })
  @IsOptional()
  @IsBoolean()
  allCombinations?: boolean;
}

export class AddVariantDto {
  @ApiProperty({ type: [String], format: "uuid", description: "One value of each of the product's options." })
  @IsArray()
  @ArrayMaxSize(MAX_OPTIONS)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  valueIds!: string[];
}

export class UpdateVariantDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: SKU_MAX, description: "Unique in the store (`sku: taken`). Null clears it." })
  @IsOptional()
  @IsString()
  @MaxLength(SKU_MAX)
  sku?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: MONEY_MAX })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  price?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: MONEY_MAX, description: "Under the price (`salePrice: under_price`)." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  salePrice?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: MONEY_MAX })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  cost?: number | null;

  @ApiPropertyOptional({ type: Number, minimum: 0, maximum: STOCK_MAX, description: "The number counted now. Recorded as a movement." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(STOCK_MAX)
  stock?: number;

  @ApiPropertyOptional({ type: String, nullable: true, format: "uuid", description: "One of the product's pictures (`pictureFileId: not_a_picture`)." })
  @IsOptional()
  @IsUUID()
  pictureFileId?: string | null;
}

// ---- Categories ----

export class CategoryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ description: "Products in it that are not archived." })
  products!: number;
}

export class SaveCategoryDto {
  @ApiProperty({ type: CategoryNameInputDto, description: "In at least one language." })
  @ValidateNested()
  @Type(() => CategoryNameInputDto)
  name!: CategoryNameInputDto;

  @ApiPropertyOptional({ maxLength: SLUG_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(SLUG_MAX)
  slug?: string;
}

export class OrderCategoriesDto {
  @ApiProperty({ type: [String], format: "uuid", description: "Every category of the store, in the order wanted." })
  @IsArray()
  @ArrayMaxSize(MAX_CATEGORIES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

// ---- Specs ----

export class SpecNameInputDto extends textInput(SPEC_NAME_MAX) {}
export class SpecTextInputDto extends textInput(SPEC_TEXT_MAX) {}
export class BuyerLabelInputDto extends textInput(BUYER_LABEL_MAX) {}
export class SectionTitleInputDto extends textInput(SECTION_TITLE_MAX) {}

export class SpecChoiceDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;
}

export class SpecDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ enum: SPEC_TYPES, enumName: "SpecType" })
  type!: SpecType;

  @ApiProperty({ type: [SpecChoiceDto], description: "For a choice, in order. Empty otherwise." })
  choices!: SpecChoiceDto[];

  @ApiProperty({ description: "A choice shoppers can narrow the store's products by." })
  filterable!: boolean;
}

export class SpecChoiceInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "A choice the spec has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ type: ValueLabelInputDto })
  @ValidateNested()
  @Type(() => ValueLabelInputDto)
  label!: ValueLabelInputDto;
}

export class SaveSpecDto {
  @ApiProperty({ type: SpecNameInputDto, description: "In at least one language." })
  @ValidateNested()
  @Type(() => SpecNameInputDto)
  name!: SpecNameInputDto;

  @ApiPropertyOptional({ enum: SPEC_TYPES, enumName: "SpecType", description: "Needed for a new spec; a spec keeps its type for good." })
  @IsOptional()
  @IsIn(SPEC_TYPES)
  type?: SpecType;

  @ApiPropertyOptional({ type: [SpecChoiceInputDto], maxItems: MAX_CHOICES, description: "For a choice: all of them, in order. One left out is removed, and products that had it no longer state the spec." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHOICES)
  @ValidateNested({ each: true })
  @Type(() => SpecChoiceInputDto)
  choices?: SpecChoiceInputDto[];

  @ApiPropertyOptional({ description: "Only a choice can be (`filterable: only_a_choice`)." })
  @IsOptional()
  @IsBoolean()
  filterable?: boolean;
}

export class OrderSpecsDto {
  @ApiProperty({ type: [String], format: "uuid", description: "Every spec of the store, in the order wanted." })
  @IsArray()
  @ArrayMaxSize(MAX_SPECS)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

export class SpecValueDto {
  @ApiProperty({ format: "uuid" })
  specId!: string;

  @ApiProperty({ type: LocalTextDto, nullable: true, description: "For a text spec." })
  text!: LocalTextDto | null;

  @ApiProperty({ type: Number, nullable: true, description: "For a number spec." })
  number!: number | null;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "For a choice." })
  choiceId!: string | null;
}

export class SpecValueInputDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  specId!: string;

  @ApiPropertyOptional({ type: SpecTextInputDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => SpecTextInputDto)
  text?: SpecTextInputDto | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsNumber()
  number?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: "uuid" })
  @IsOptional()
  @IsUUID()
  choiceId?: string | null;
}

export class SaveSpecValuesDto {
  @ApiProperty({ type: [SpecValueInputDto], maxItems: MAX_SPECS, description: "Everything the product states, each spec once. A spec left out, or sent empty, is not stated." })
  @IsArray()
  @ArrayMaxSize(MAX_SPECS)
  @ValidateNested({ each: true })
  @Type(() => SpecValueInputDto)
  specs!: SpecValueInputDto[];
}

// ---- Buyer fields ----

export class BuyerFieldDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;

  @ApiProperty()
  required!: boolean;

  @ApiProperty({ description: "The longest answer taken." })
  maxLength!: number;
}

export class BuyerFieldInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "A field the product has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ type: BuyerLabelInputDto, description: "What the shopper is asked, in at least one language." })
  @ValidateNested()
  @Type(() => BuyerLabelInputDto)
  label!: BuyerLabelInputDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: BUYER_ANSWER_MAX, default: BUYER_ANSWER_DEFAULT })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(BUYER_ANSWER_MAX)
  maxLength?: number;
}

export class SaveBuyerFieldsDto {
  @ApiProperty({ type: [BuyerFieldInputDto], maxItems: MAX_BUYER_FIELDS, description: "All of the product's buyer fields, in order. One left out is removed." })
  @IsArray()
  @ArrayMaxSize(MAX_BUYER_FIELDS)
  @ValidateNested({ each: true })
  @Type(() => BuyerFieldInputDto)
  fields!: BuyerFieldInputDto[];
}

// ---- Formatted sections ----

const document = { type: "object", nullable: true, additionalProperties: true, description: "A formatted document (`readRichText` of `@orvistra/templates`): `{ type: \"doc\", content: [...] }` of paragraphs, headings (levels 2 and 3), lists, tables and pictures, with bold, italic and links. Never HTML. Null where not written." } as const;

export class SectionContentDto {
  @ApiProperty(document)
  en!: Record<string, unknown> | null;

  @ApiProperty(document)
  ar!: Record<string, unknown> | null;
}

export class SectionContentInputDto {
  @ApiPropertyOptional({ ...document, description: `${document.description} Left out: this language keeps what it had.` })
  @IsOptional()
  @IsObject()
  en?: Record<string, unknown> | null;

  @ApiPropertyOptional({ ...document, description: `${document.description} Left out: this language keeps what it had.` })
  @IsOptional()
  @IsObject()
  ar?: Record<string, unknown> | null;
}

export class ProductSectionDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: SectionContentDto })
  content!: SectionContentDto;
}

export class SectionInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "A section the product has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ type: SectionTitleInputDto })
  @ValidateNested()
  @Type(() => SectionTitleInputDto)
  title!: SectionTitleInputDto;

  @ApiPropertyOptional({ type: SectionContentInputDto, description: "Left out: each language keeps what it had; a new section is then written in neither." })
  @IsOptional()
  @ValidateNested()
  @Type(() => SectionContentInputDto)
  content?: SectionContentInputDto;
}

export class SaveSectionsDto {
  @ApiProperty({ type: [SectionInputDto], maxItems: MAX_SECTIONS, description: "All of the product's sections, in the order its page shows them. One left out is removed." })
  @IsArray()
  @ArrayMaxSize(MAX_SECTIONS)
  @ValidateNested({ each: true })
  @Type(() => SectionInputDto)
  sections!: SectionInputDto[];
}

// ---- Staff ----

export class CatalogNumbersDto {
  @ApiProperty({ description: "Stores with at least one product that is not archived." })
  storesWithProducts!: number;

  @ApiProperty({ description: "Products that are not archived." })
  products!: number;

  @ApiProperty({ description: "Of them, on a store." })
  published!: number;

  @ApiProperty()
  archived!: number;

  @ApiProperty({ description: "Variants of products that are not archived." })
  variants!: number;

  @ApiProperty({ description: "Variants of products on a store with none left to sell." })
  outOfStock!: number;

  @ApiProperty({ description: "Products added in the last 7 days." })
  addedLast7Days!: number;
}
