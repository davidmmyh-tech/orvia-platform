import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, Validate, ValidateNested, ValidatorConstraint, type ValidatorConstraintInterface } from "class-validator";
import { DESCRIPTION_MAX } from "./catalog-rules";
import { LocalTextDto } from "./catalog.dto";
import { IMPORT_CELL_MAX, IMPORT_MAX_ROWS, IMPORT_RULES, type ImportRule } from "./product-import-rules";

/** What an import sends and gets back (docs/features/commerce/catalog.md, Importing products). */
const MAX_FIELDS = 60;

/** Checked in one pass: a class per cell would take longer than the import. */
@ValidatorConstraint({ name: "cells" })
class IsCells implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return Array.isArray(value) && value.length <= MAX_FIELDS && value.every((cell) => typeof cell === "string" && cell.length <= IMPORT_CELL_MAX);
  }
}

export class ImportFieldDto {
  @ApiProperty({ example: "title_en", description: "`product` (rows with the same value are one product), `title_en`, `title_ar`, `description_en`, `description_ar`, `categories`, `slug`, `price`, `compare_price`, `sale_price`, `cost`, `stock`, `sku`, `option_1` to `option_3` (an option's name), `value_1` to `value_3`, or `spec:<id>`." })
  @IsString()
  @MaxLength(60)
  field!: string;

  @ApiPropertyOptional({ description: "Which cell of a row fills it, counted from 0." })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_FIELDS - 1)
  column?: number;

  @ApiPropertyOptional({ maxLength: DESCRIPTION_MAX, description: "What an empty cell takes, or every row where no column is given. Not for `product`, `slug` or `sku`." })
  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  default?: string;
}

export class ImportRowDto {
  @ApiProperty({ description: "Its line in the person's file." })
  @IsInt()
  @Min(1)
  @Max(2_000_000)
  line!: number;

  @ApiProperty({ type: [String], description: `Only the cells a field names, as text, each up to ${String(IMPORT_CELL_MAX)} characters.` })
  @Validate(IsCells)
  cells!: string[];
}

export class ImportProductsDto {
  @ApiProperty({ type: [ImportFieldDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FIELDS)
  @ValidateNested({ each: true })
  @Type(() => ImportFieldDto)
  fields!: ImportFieldDto[];

  @ApiProperty({ type: [ImportRowDto], maxItems: IMPORT_MAX_ROWS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(IMPORT_MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ImportRowDto)
  rows!: ImportRowDto[];
}

export class RunImportDto extends ImportProductsDto {
  @ApiPropertyOptional({ description: "Also put the products with nothing missing on the store." })
  @IsOptional()
  @IsBoolean()
  publish?: boolean;
}

export class ImportProblemDto {
  @ApiProperty({ description: "The row's line in the file; 0 for a default the person typed." })
  line!: number;

  @ApiProperty()
  field!: string;

  @ApiProperty({ enum: IMPORT_RULES, enumName: "ImportRule" })
  rule!: ImportRule;

  @ApiProperty({ description: "What was there, shortened; empty where nothing was." })
  value!: string;
}

export class ImportSampleDto {
  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty()
  variants!: number;

  @ApiProperty({ type: Number, nullable: true, description: "The first variant's price, in whole minor units." })
  price!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The first variant's discounted price." })
  salePrice!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Every variant's stock together; null when none was given." })
  stock!: number | null;

  @ApiProperty()
  ready!: boolean;
}

export class ImportBatchDto {
  @ApiProperty({ type: [Number], description: "The lines to send together." })
  lines!: number[];

  @ApiProperty()
  products!: number;

  @ApiProperty({ type: LocalTextDto, description: "The first product's name, to say what is being added." })
  first!: LocalTextDto;
}

export class ImportCheckDto {
  @ApiProperty({ description: "Products that would be added." })
  products!: number;

  @ApiProperty()
  variants!: number;

  @ApiProperty({ description: "Of those, how many have nothing missing. The rest are added as drafts." })
  ready!: number;

  @ApiProperty({ description: "Products an earlier import added: they are not touched." })
  already!: number;

  @ApiProperty({ description: "Products left out because of a problem." })
  leftOut!: number;

  @ApiProperty({ type: [String], description: "Categories that would be made." })
  newCategories!: string[];

  @ApiProperty({ type: [ImportProblemDto], description: "The first 200, in the file's order." })
  problems!: ImportProblemDto[];

  @ApiProperty()
  problemCount!: number;

  @ApiProperty({ type: [ImportSampleDto], description: "The first few products as they would be added." })
  sample!: ImportSampleDto[];

  @ApiProperty({ type: [ImportBatchDto], description: "The parts to send the import in, one after the other." })
  batches!: ImportBatchDto[];
}

export class ImportedDto {
  @ApiProperty({ description: "Products added by this request." })
  added!: number;

  @ApiProperty({ description: "Products that were there already, from this import sent again or an earlier one." })
  already!: number;

  @ApiProperty()
  leftOut!: number;

  @ApiProperty({ type: [ImportProblemDto] })
  problems!: ImportProblemDto[];
}
