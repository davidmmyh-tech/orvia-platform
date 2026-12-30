/** A run of the Web designer on a custom page (docs/features/sites/custom-pages.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { PAGE_KIND_IDS, type PageKind } from "@/modules/core/team/team.module";
import { PICTURE_ERRORS, type PictureError } from "@/modules/core/sites/sites.module";
import { PAGE_NOTE_MAX, PAGE_PICTURES_MAX, PAGE_RUN_ERRORS, PAGE_RUN_STATUSES, type PageRunError, type PageRunStatus } from "./page-run-rules";

export class PageRunDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: PAGE_RUN_STATUSES, enumName: "PageRunStatus", description: "`queued` and `working`: it is running, and the page is not to be edited meanwhile. `done`: the page's draft is what it wrote. `failed`: nothing was written." })
  status!: PageRunStatus;

  @ApiProperty({ enum: PAGE_RUN_ERRORS, enumName: "PageRunError", nullable: true, description: "Why it wrote nothing, as a key; null otherwise." })
  error!: PageRunError | null;

  @ApiProperty({ description: "How many pictures the Web designer asked of the Designer for the page." })
  picturesAsked!: number;

  @ApiProperty({ description: "How many of them were made and are on the page." })
  pictures!: number;

  @ApiProperty({ enum: PICTURE_ERRORS, enumName: "StorePictureError", nullable: true, description: "Why fewer pictures were made than asked for, or none could be asked for (`picturesAsked` is then 0), as a key; null otherwise. The page itself is written either way." })
  pictureError!: PictureError | null;

  @ApiProperty({ description: "The credits it took, its pictures included: known once it has ended." })
  credits!: number;

  @ApiProperty({ description: "Whether the draft it replaced can be put back: until the page is saved again." })
  canUndo!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  finishedAt!: string | null;
}

export class PageRunStateDto {
  @ApiProperty({ type: PageRunDto, nullable: true, description: "The page's last run, or null when it never had one." })
  latest!: PageRunDto | null;
}

export class StartPageRunDto {
  @ApiPropertyOptional({ maxLength: PAGE_NOTE_MAX, description: "What the person asks for in their own words. Never logged." })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_NOTE_MAX)
  note?: string;

  @ApiPropertyOptional({ enum: PAGE_KIND_IDS, enumName: "PageKind", description: "What kind of page it is: its sections and their order follow from it, each only with the facts it needs. Left out: the Web designer settles on one for an empty page, and a page written again keeps its shape.", example: "collection" })
  @IsOptional()
  @IsIn(PAGE_KIND_IDS)
  kind?: PageKind;

  @ApiPropertyOptional({ description: `Also have the Designer make pictures for the page, up to ${String(PAGE_PICTURES_MAX)}: the Web designer says what each should show and places it. Pictures already on the page stay. Each uses credits of its own.`, default: false })
  @IsOptional()
  @IsBoolean()
  pictures?: boolean;
}

export class PageNumbersDto {
  @ApiProperty({ description: "Custom pages kept across every store." })
  pages!: number;

  @ApiProperty({ description: "Those that are public." })
  published!: number;

  @ApiProperty({ description: "Pages the Web designer wrote in the last 30 days." })
  written!: number;

  @ApiProperty({ description: "Its runs in the last 30 days that wrote nothing." })
  failed!: number;

  @ApiProperty({ description: "Runs waiting or working now." })
  running!: number;
}
