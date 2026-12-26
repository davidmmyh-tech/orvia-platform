/** A store's custom pages as the stores app draws them (docs/features/sites/custom-pages.md). */
import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import type { PageBody } from "@orvistra/templates";
import { StoreProductCardDto } from "@/modules/core/commerce/commerce.module";
import { StorePictureDto, StoreVideoDto } from "@/modules/core/sites/sites.module";
import { PageTextDto } from "./store-pages.dto";

export class PublicPageRefDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: PageTextDto })
  title!: PageTextDto;

  @ApiProperty()
  inMenu!: boolean;

  @ApiProperty({ description: "Whether search engines may list it." })
  listed!: boolean;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class PublicPagesDto {
  @ApiProperty({ type: [PublicPageRefDto], description: "The store's public pages, the first published first: the menu's order." })
  items!: PublicPageRefDto[];
}

export class PageBodyDto {
  @ApiProperty({ type: "array", items: {}, description: "`PageNode[]` of `@orvistra/templates`: the checked tree." })
  tree!: PageBody["tree"];

  @ApiProperty({ description: "Scoped to the page's own element." })
  css!: string;
}

class PageBodiesDto {
  @ApiProperty({ type: PageBodyDto, nullable: true })
  en!: PageBodyDto | null;

  @ApiProperty({ type: PageBodyDto, nullable: true })
  ar!: PageBodyDto | null;
}

export class PageProductsDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null: the whole store." })
  category!: string | null;

  @ApiProperty()
  count!: number;

  @ApiProperty({ type: [StoreProductCardDto] })
  items!: StoreProductCardDto[];
}

export const PAGE_DISCOUNT_STATES = ["active", "scheduled", "over"] as const;
export class PageDiscountDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: String, nullable: true, description: "The code to type; null for one that applies by itself." })
  code!: string | null;

  @ApiProperty({ type: PageTextDto })
  name!: PageTextDto;

  @ApiProperty({ enum: ["percent", "fixed"] })
  valueKind!: "percent" | "fixed";

  @ApiProperty()
  value!: number;

  @ApiProperty({ type: Number, nullable: true })
  minimumSubtotal!: number | null;

  @ApiProperty({ enum: PAGE_DISCOUNT_STATES, description: "`over`: ended or used up; the page stays and says so." })
  state!: (typeof PAGE_DISCOUNT_STATES)[number];

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  endsAt!: string | null;
}

@ApiExtraModels(StorePictureDto, StoreVideoDto)
export class PublicPageDto extends PublicPageRefDto {
  @ApiProperty({ type: PageTextDto })
  description!: PageTextDto;

  @ApiProperty({ type: PageBodiesDto, description: "Per language; null where the page was not written in it." })
  bodies!: PageBodiesDto;

  @ApiProperty({ type: [StoreProductCardDto], description: "The products its blocks name, as they are now. One that is not on the store is not here, and its block is not drawn." })
  products!: StoreProductCardDto[];

  @ApiProperty({ type: [PageProductsDto], description: "What each products block shows." })
  lists!: PageProductsDto[];

  @ApiProperty({ type: [PageDiscountDto] })
  discounts!: PageDiscountDto[];

  @ApiProperty({ type: String, nullable: true, description: "The store's number for its chat block; null when the page has none or the store gave no number." })
  chatPhone!: string | null;

  @ApiProperty({ type: "object", additionalProperties: { $ref: getSchemaPath(StorePictureDto) }, description: "The size and public copies of every picture this answer names, by file id." })
  pictureFacts!: Record<string, StorePictureDto>;

  @ApiProperty({ type: "object", additionalProperties: { $ref: getSchemaPath(StoreVideoDto) }, description: "The size, length, poster and public copies of every video of the workspace its video blocks name, by file id. One that is gone is not here, and its block is not drawn." })
  videoFacts!: Record<string, StoreVideoDto>;
}
