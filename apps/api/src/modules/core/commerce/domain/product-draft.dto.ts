/** The Store manager's drafts (docs/features/commerce/store-manager.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from "class-validator";
import { LocalTextDto } from "./catalog.dto";
import { MAX_PICTURES } from "./catalog-rules";
import {
  DRAFT_DECISIONS,
  DRAFT_EFFECTS,
  DRAFT_ERRORS,
  DRAFT_GROUPS,
  DRAFT_MISSING,
  DRAFT_NEW_SPECS,
  DRAFT_NOTE_MAX,
  DRAFT_NUMBER_EFFECTS,
  DRAFT_STATUSES,
  DRAFT_WORDS_MAX,
  type DraftDecision,
  type DraftEffect,
  type DraftError,
  type DraftGroup,
  type DraftMissing,
  type DraftNumberEffect,
  DRAFTS_PER_REQUEST,
  type DraftStatus,
} from "./product-draft-rules";

export class DraftCategoryDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "One of the store's categories; null when a new one is proposed." })
  id!: string | null;

  @ApiProperty({ type: LocalTextDto, nullable: true, description: "A category the store does not have yet: created when the draft is approved, unless it is left out. Null for an existing one." })
  name!: LocalTextDto | null;
}

export class DraftSpecDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "One of the store's specs; null for a proposed new one." })
  specId!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "A proposed new spec's key in this draft, to leave it out when approving. Null for an existing one." })
  key!: string | null;

  @ApiProperty({ type: LocalTextDto, nullable: true, description: "A proposed new spec's name." })
  name!: LocalTextDto | null;

  @ApiProperty({ enum: ["text", "number"], nullable: true, description: "A proposed new spec's kind." })
  type!: "text" | "number" | null;

  @ApiProperty({ type: LocalTextDto, nullable: true })
  text!: LocalTextDto | null;

  @ApiProperty({ type: Number, nullable: true })
  number!: number | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true })
  choiceId!: string | null;
}

export class DraftOptionDto {
  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: [LocalTextDto] })
  values!: LocalTextDto[];
}

export class DraftPictureDto {
  @ApiProperty({ format: "uuid" })
  fileId!: string;

  @ApiProperty({ type: LocalTextDto })
  alt!: LocalTextDto;
}

export class ProductProposalDto {
  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto })
  description!: LocalTextDto;

  @ApiProperty({ type: String, nullable: true, description: "The address proposed for a new product. An existing product keeps its own." })
  slug!: string | null;

  @ApiProperty({ type: DraftCategoryDto, nullable: true })
  category!: DraftCategoryDto | null;

  @ApiProperty({ type: [DraftSpecDto] })
  specs!: DraftSpecDto[];

  @ApiProperty({ type: [DraftOptionDto], description: "What a shopper chooses between. Empty for a product that has its options already." })
  options!: DraftOptionDto[];

  @ApiProperty({ type: Number, nullable: true, description: "The price the person wrote, in minor units of the store's currency; null when they wrote none. Never worked out or guessed." })
  price!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The stock number the person wrote; null when they wrote none, or only how many more there are." })
  stock!: number | null;

  @ApiProperty({ type: [DraftPictureDto], description: "The pictures given, in the order proposed." })
  pictures!: DraftPictureDto[];
}

/** One number of a product a draft prepares: what it is now, and what approving does to it. */
export class DraftNumberChangeDto {
  @ApiProperty({ type: Number, nullable: true, description: "What it is now, when it is one number for the whole product: the price every variant has, in minor units, or how many are in stock of a product with one variant. Null: it has none, or its variants have numbers of their own.", example: 25000 })
  from!: number | null;

  @ApiProperty({ enum: DRAFT_NUMBER_EFFECTS, enumName: "ProductDraftNumberEffect", nullable: true, description: "What approving does. `set`: it becomes the draft's. `fills`: only the variants that have none get the draft's. `kept`: the variants have numbers of their own, which stay; they are changed on the product's page. Null: nothing changes, since the draft holds no such number or the product has it already." })
  effect!: DraftNumberEffect | null;
}

/** The product a draft prepares, as it is now, and what approving does to its numbers. */
export class DraftedProductDto {
  @ApiProperty({ type: LocalTextDto, description: "Its name now." })
  title!: LocalTextDto;

  @ApiProperty({ type: DraftNumberChangeDto })
  price!: DraftNumberChangeDto;

  @ApiProperty({ type: DraftNumberChangeDto })
  stock!: DraftNumberChangeDto;

  @ApiProperty({ description: "The new price is not above its sale price, so approving also takes the sale price off." })
  saleEnds!: boolean;
}

export class ProductDraftDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The product it prepares; null for a new product until the draft is approved." })
  productId!: string | null;

  @ApiProperty({ description: "What the person said about the product." })
  words!: string;

  @ApiProperty({ enum: DRAFT_STATUSES, enumName: "ProductDraftStatus", description: "`queued` and `working`: the Store manager is on it. `done`: `proposal` holds the draft. `failed`: see `error`; a draft made by an earlier run is still there." })
  status!: DraftStatus;

  @ApiProperty({ enum: DRAFT_ERRORS, enumName: "ProductDraftError", nullable: true, description: "Why the last run failed, as a key; null otherwise." })
  error!: DraftError | null;

  @ApiProperty({ enum: DRAFT_GROUPS, enumName: "ProductDraftGroup", nullable: true, description: "The one part the last run was asked for again; null: the whole draft." })
  group!: DraftGroup | null;

  @ApiProperty({ enum: DRAFT_DECISIONS, enumName: "ProductDraftDecision", nullable: true, description: "`open`: there is a draft to approve or discard. `applied` or `discarded` once decided. Null: no draft was made yet." })
  decision!: DraftDecision | null;

  @ApiProperty({ type: ProductProposalDto, nullable: true, description: "The draft, while it waits for its answer." })
  proposal!: ProductProposalDto | null;

  @ApiProperty({ enum: DRAFT_MISSING, enumName: "ProductDraftMissing", isArray: true, description: "What the product would still lack after approving: shown before the person decides." })
  missing!: DraftMissing[];

  @ApiProperty({ type: DraftedProductDto, nullable: true, description: "While there is a draft to approve of a product that exists: that product now, and what approving does to its price and stock. Null otherwise." })
  product!: DraftedProductDto | null;

  @ApiProperty({ enum: DRAFT_EFFECTS, enumName: "ProductDraftEffect", nullable: true, description: "What approving does, while there is a draft to approve: `new_product` adds a draft product; `changes_product` changes a product that is not on the store; `changes_public_product` changes one shoppers see, at once. It never publishes. Null when there is nothing to approve." })
  approves!: DraftEffect | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The chat whose proposal asked for it, while that chat has it. Null when it was asked for on the products pages." })
  chatId!: string | null;

  @ApiProperty({ description: "The credits its runs took so far." })
  credits!: number;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  finishedAt!: string | null;
}

export class ProductDraftsDto {
  @ApiProperty({ type: [ProductDraftDto], description: "The drafts not decided yet, newest first: running, waiting for an answer, or failed." })
  items!: ProductDraftDto[];
}

export class DraftAskDto {
  @ApiPropertyOptional({ format: "uuid", description: "Prepare this product. Left out: a new product." })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiProperty({ maxLength: DRAFT_WORDS_MAX, description: "What the person says about the product, in their own words: what it is, its sizes or colours, and its price and stock if they want them set. Needed for a new product unless pictures are given.", example: "Leather tote bag, two sizes, 250 EGP, 20 in stock" })
  @IsString()
  @MaxLength(DRAFT_WORDS_MAX)
  words!: string;

  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: MAX_PICTURES, description: "Pictures of the product from the workspace's files, in the order given." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PICTURES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  fileIds?: string[];
}

export class AskDraftsDto {
  @ApiProperty({ type: [DraftAskDto], minItems: 1, maxItems: DRAFTS_PER_REQUEST, description: "One entry per product: each is its own run and its own charge." })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(DRAFTS_PER_REQUEST)
  @ValidateNested({ each: true })
  @Type(() => DraftAskDto)
  items!: DraftAskDto[];
}

export class RedoDraftDto {
  @ApiProperty({ enum: DRAFT_GROUPS, enumName: "ProductDraftGroup", description: "The part to make again; the rest of the draft stays." })
  @IsIn(DRAFT_GROUPS)
  group!: DraftGroup;

  @ApiPropertyOptional({ maxLength: DRAFT_NOTE_MAX, description: "What to change, in the person's words." })
  @IsOptional()
  @IsString()
  @MaxLength(DRAFT_NOTE_MAX)
  note?: string;
}

export class ApproveDraftDto {
  @ApiPropertyOptional({ description: "Leave the proposed new category out: the product is approved without it." })
  @IsOptional()
  @IsBoolean()
  withoutNewCategory?: boolean;

  @ApiPropertyOptional({ type: [String], maxItems: DRAFT_NEW_SPECS, description: "Proposed new specs to leave out, by their `key`." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(DRAFT_NEW_SPECS)
  @IsString({ each: true })
  withoutNewSpecs?: string[];
}

export class DraftNumbersDto {
  @ApiProperty({ description: "Runs in the last 30 days that made a draft." })
  made!: number;

  @ApiProperty({ description: "Runs in the last 30 days that made none." })
  failed!: number;

  @ApiProperty({ description: "Runs waiting or working now." })
  running!: number;

  @ApiProperty({ description: "Drafts waiting for a person's answer now." })
  waiting!: number;
}
