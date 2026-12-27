/** What the API answers the sites app for a store's catalog (docs/features/commerce/storefront-catalog.md). Never a cost, a SKU or a stock number. */
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, getSchemaPath } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { StorePictureDto } from "@/modules/core/sites/sites.module";
import { LocalTextDto } from "./catalog.dto";
import { MONEY_MAX, SLUG_MAX } from "./catalog-rules";
import { MAX_SPEC_FILTERS, SEARCH_MAX, STORE_SORTS, type StoreSort } from "./store-catalog-rules";

const money = { type: Number, nullable: true, description: "In the store's currency, whole minor units." } as const;
const pictureFacts = {
  type: "object",
  additionalProperties: { $ref: getSchemaPath(StorePictureDto) },
  description: "The size and the public copies of every picture this answer names, by file id. A file that is gone is not here, and is named nowhere in the answer.",
} as const;

export class StoreCategoryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ description: "Its part of its address: `/categories/{slug}`." })
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ description: "How many of the store's shown products are in it." })
  products!: number;
}

export class StoreFilterChoiceDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;
}

export class StoreFilterDto {
  @ApiProperty({ format: "uuid", description: "The spec's id: a list is narrowed with `spec={id}:{choice id}`." })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: [StoreFilterChoiceDto] })
  choices!: StoreFilterChoiceDto[];
}

export class StoreCatalogDto {
  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty({ description: "How many digits follow the point in this currency." })
  minorUnits!: number;

  @ApiProperty({ description: "How many products the store shows." })
  products!: number;

  @ApiProperty({ description: "How many of them are on sale: a sale price, or a discount their pages show." })
  onSale!: number;

  @ApiProperty({ type: [StoreCategoryDto], description: "The categories with at least one shown product, in the merchant's order." })
  categories!: StoreCategoryDto[];

  @ApiProperty({ type: [StoreFilterDto], description: "The specs shoppers narrow a list by: each a choice from a list." })
  filters!: StoreFilterDto[];
}

export class StoreProductCardDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "0a1b2c3d", description: "What finds the product in its address: `/products/{slug}-{key}`." })
  key!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its first picture; one of `pictureFacts`." })
  coverFileId!: string | null;

  @ApiProperty({ type: LocalTextDto, description: "What the cover shows, for someone who cannot see it." })
  coverAlt!: LocalTextDto;

  @ApiProperty({ ...money, description: "The lowest price it sells at now. In the store's currency, whole minor units." })
  price!: number | null;

  @ApiProperty({ ...money, description: "The price crossed out beside it, when that variant is on sale." })
  compareAt!: number | null;

  @ApiProperty({ description: "Its variants sell at different prices: the page says \"from\"." })
  from!: boolean;

  @ApiProperty({ description: "At least one variant can be bought. False: shown as out of stock, never hidden." })
  available!: boolean;

  @ApiProperty()
  featured!: boolean;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "The variant a list adds to the cart by itself: of a product with one variant that can be bought and no question that must be answered. Null: it is chosen on the product's page." })
  buyVariantId!: string | null;
}

export class ListStoreProductsDto {
  @ApiPropertyOptional({ maxLength: SLUG_MAX, description: "A category's slug." })
  @IsOptional()
  @IsString()
  @MaxLength(SLUG_MAX)
  category?: string;

  @ApiPropertyOptional({ enum: STORE_SORTS, description: "Left out: featured products first, then the newest." })
  @IsOptional()
  @IsIn(STORE_SORTS)
  sort?: StoreSort;

  @ApiPropertyOptional({ minimum: 0, maximum: MONEY_MAX, description: "Sells at this much or more, in minor units." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  priceMin?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: MONEY_MAX, description: "Sells at this much or less, in minor units." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  priceMax?: number;

  @ApiPropertyOptional({ type: [String], maxItems: MAX_SPEC_FILTERS, example: ["5f0c…:c1"], description: "`{spec id}:{choice id}`, repeated. A product must have one of the choices asked of each spec. A pair that names nothing narrows nothing." })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]))
  @IsArray()
  @ArrayMaxSize(MAX_SPEC_FILTERS)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  spec?: string[];

  @ApiPropertyOptional({ type: Boolean, description: "Only products on sale: a sale price, or a discount their pages show." })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === "true" ? true : value === "false" ? false : value))
  @IsBoolean()
  onSale?: boolean;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class SearchStoreProductsDto extends ListStoreProductsDto {
  @ApiProperty({ maxLength: SEARCH_MAX, description: "What the shopper typed. Matched against titles in both languages and SKUs, by trigram: no stemming. Under 2 letters finds nothing." })
  @IsString()
  @MaxLength(SEARCH_MAX)
  q!: string;
}

@ApiExtraModels(StorePictureDto)
export class StoreProductsDto {
  @ApiProperty({ type: [StoreProductCardDto] })
  items!: StoreProductCardDto[];

  @ApiProperty({ description: "How many products the list has in all." })
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty({ description: "At least 1: an empty list has one page that says so." })
  pages!: number;

  @ApiProperty(pictureFacts)
  pictureFacts!: Record<string, StorePictureDto>;
}

export class StoreShelfDto {
  @ApiProperty({ description: "The category's slug; its name is in the catalog." })
  category!: string;

  @ApiProperty({ type: [StoreProductCardDto] })
  items!: StoreProductCardDto[];
}

@ApiExtraModels(StorePictureDto)
export class StoreShelvesDto {
  @ApiProperty({ type: [StoreShelfDto], description: "The first categories with a shown product, in the merchant's order, each with the first of its products." })
  shelves!: StoreShelfDto[];

  @ApiProperty({ type: [StoreProductCardDto], description: "The first of the products on sale." })
  offers!: StoreProductCardDto[];

  @ApiProperty(pictureFacts)
  pictureFacts!: Record<string, StorePictureDto>;
}

export class StoreOptionValueDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;
}

export class StoreOptionDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: [StoreOptionValueDto] })
  values!: StoreOptionValueDto[];
}

export class StoreVariantDto {
  @ApiProperty({ format: "uuid", description: "The variant for good: what a cart line names." })
  id!: string;

  @ApiProperty({ type: [String], description: "Its value for each of the product's options, in the options' order. Empty for a product with no options." })
  valueIds!: string[];

  @ApiProperty({ description: "What it sells at now, in the store's currency, whole minor units." })
  price!: number;

  @ApiProperty({ ...money, description: "Its price crossed out, when it is on sale." })
  compareAt!: number | null;

  @ApiProperty({ description: "Can be bought now. The number left is never sent." })
  available!: boolean;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its own picture among the product's." })
  pictureFileId!: string | null;
}

export class StoreProductPictureDto {
  @ApiProperty({ format: "uuid" })
  fileId!: string;

  @ApiProperty({ type: LocalTextDto })
  alt!: LocalTextDto;
}

export class StoreProductSpecDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto, nullable: true, description: "A text, or a choice's label. Null for a number." })
  text!: LocalTextDto | null;

  @ApiProperty({ type: Number, nullable: true, description: "A number, for the page to write in its language." })
  number!: number | null;
}

export class StoreSectionContentDto {
  @ApiProperty({ type: Object, nullable: true, additionalProperties: true, description: "A formatted document as `readRichText` of `@orvistra/templates` reads it, or null where not written." })
  en!: Record<string, unknown> | null;

  @ApiProperty({ type: Object, nullable: true, additionalProperties: true })
  ar!: Record<string, unknown> | null;
}

export class StoreProductSectionDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: StoreSectionContentDto })
  content!: StoreSectionContentDto;
}

export class StoreProductCategoryDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;
}

/** What the product asks the shopper when it is added to the cart (an engraving, a note). */
export class StoreBuyerFieldDto {
  @ApiProperty({ format: "uuid", description: "The answer's key in `answers` when adding to the cart." })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  label!: LocalTextDto;

  @ApiProperty()
  required!: boolean;

  @ApiProperty({ description: "The longest answer it takes." })
  maxLength!: number;
}

@ApiExtraModels(StorePictureDto)
export class StoreProductDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "0a1b2c3d" })
  key!: string;

  @ApiProperty({ description: "The slug it has now: an address with another is sent to this one." })
  slug!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto })
  description!: LocalTextDto;

  @ApiProperty({ type: [StoreProductCategoryDto], description: "Its categories, in the merchant's order: the first is the way back the page shows." })
  categories!: StoreProductCategoryDto[];

  @ApiProperty({ type: [StoreOptionDto] })
  options!: StoreOptionDto[];

  @ApiProperty({ type: [StoreVariantDto], description: "Every combination that exists, in the merchant's order; one for a product with no options." })
  variants!: StoreVariantDto[];

  @ApiProperty({ type: [StoreProductPictureDto], description: "In order: the first is the cover." })
  pictures!: StoreProductPictureDto[];

  @ApiProperty({ type: [StoreProductSpecDto], description: "What the product states, in the specs' order." })
  specs!: StoreProductSpecDto[];

  @ApiProperty({ type: [StoreProductSectionDto], description: "Its formatted sections, in order; one written in neither language is left out." })
  sections!: StoreProductSectionDto[];

  @ApiProperty({ type: [StoreBuyerFieldDto], description: "What it asks the shopper when it is added to the cart, in order." })
  buyerFields!: StoreBuyerFieldDto[];

  @ApiProperty({ type: [StoreProductCardDto], description: "Other products from its categories, newest first." })
  others!: StoreProductCardDto[];

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty(pictureFacts)
  pictureFacts!: Record<string, StorePictureDto>;
}

export class StoreProductAddressDto {
  @ApiProperty({ example: "0a1b2c3d" })
  key!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class StoreCategoryAddressDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class StoreCatalogAddressesDto {
  @ApiProperty({ type: [StoreProductAddressDto], description: "The newest 5,000 shown products." })
  products!: StoreProductAddressDto[];

  @ApiProperty({ type: [StoreCategoryAddressDto], description: "The categories with at least one shown product." })
  categories!: StoreCategoryAddressDto[];
}
