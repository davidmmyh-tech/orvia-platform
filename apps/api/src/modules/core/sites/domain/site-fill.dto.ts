/** A run of the fill action on a store's site (docs/features/sites/fill.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";
import { FILL_ERRORS, FILL_NOTE_MAX, FILL_STATUSES, type FillError, type FillStatus, PROPOSAL_STATES, type ProposalState } from "./site-fill-rules";
import { PICTURE_ERRORS, type PictureError } from "./drawn-picture-rules";

export class SiteFillDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: FILL_STATUSES, enumName: "SiteFillStatus", description: "`queued` and `working`: it is running, and the site is not to be edited meanwhile. `done`: the site's settings hold what it wrote. `failed`: nothing was written; when changes were asked for on a proposal (`store_fillAgain`), that proposal is `open` again as it was." })
  status!: FillStatus;

  @ApiProperty({ type: String, nullable: true, description: "The one group of settings it writes; null: every group." })
  group!: string | null;

  @ApiProperty({ enum: FILL_ERRORS, enumName: "SiteFillError", nullable: true, description: "Why the Web designer wrote nothing, as a key; null otherwise. On a run that is `done`: only pictures were made." })
  error!: FillError | null;

  @ApiProperty({ description: "How many settings the Web designer wrote: texts, and its choices of sections and layout." })
  filled!: number;

  @ApiProperty({ description: "How many places the Designer was asked for a picture." })
  picturesAsked!: number;

  @ApiProperty({ description: "How many pictures were made and put in their place." })
  pictures!: number;

  @ApiProperty({ enum: PICTURE_ERRORS, enumName: "StorePictureError", nullable: true, description: "Why fewer pictures were made than asked for, as a key; null otherwise." })
  pictureError!: PictureError | null;

  @ApiProperty({ description: "The credits it took: known once it has ended." })
  credits!: number;

  @ApiProperty({
    enum: PROPOSAL_STATES,
    enumName: "SiteProposalState",
    nullable: true,
    description: "Null: the run wrote the site itself (the store was a draft). Otherwise the store was public and nothing was written: `open` waits for `store_approveProposal` or `store_discardProposal`; `applied` and `discarded` say which it was.",
  })
  proposal!: ProposalState | null;

  @ApiProperty({
    type: "object",
    additionalProperties: true,
    nullable: true,
    description: "An open proposal's changes: each setting's path with the value it would get, in the shape `store_saveSite` takes. The pictures it names are in `store_site`'s `pictures`. Null otherwise.",
    example: { "home.hero.title": { en: "Bags that last", ar: "" } },
  })
  proposed!: Record<string, unknown> | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  finishedAt!: string | null;
}

export class SiteFillStateDto {
  @ApiProperty({ type: SiteFillDto, nullable: true, description: "The store's last run, or null when it never had one." })
  latest!: SiteFillDto | null;
}

export class SiteFillAgainDto {
  @ApiProperty({ minLength: 1, maxLength: FILL_NOTE_MAX, description: "What to change in the proposal, in the person's own words. Never logged.", example: "A shorter headline, and nothing about delivery." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(FILL_NOTE_MAX)
  note!: string;

  @ApiPropertyOptional({ description: "Also have the Designer make the proposal's pictures again, each with credits of its own. Left out or false: the pictures it had are kept.", default: false })
  @IsOptional()
  @IsBoolean()
  pictures?: boolean;
}

export class StartSiteFillDto {
  @ApiProperty({ example: "essential", description: "The template the editor is showing. Refused with `site_out_of_date` when it is not the store's." })
  @IsString()
  @MaxLength(60)
  template!: string;

  @ApiProperty({ description: "The version of the template's schema the editor is showing. Refused with `site_out_of_date` when it is not the current one." })
  @IsInt()
  @Min(1)
  version!: number;

  @ApiPropertyOptional({ example: "hero", description: "One group of the template's settings to write again. Left out: every group." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  group?: string;

  @ApiPropertyOptional({ maxLength: FILL_NOTE_MAX, description: "What the person asks for in their own words (shorter, warmer, about the new collection). Never logged." })
  @IsOptional()
  @IsString()
  @MaxLength(FILL_NOTE_MAX)
  note?: string;

  @ApiPropertyOptional({ example: "essential", description: "After a change of template: the template the store used before, whose texts the Web designer reuses where they fit (fill.md, \"After changing template\"). Refused with `nothing_to_adapt` when it is the one the store uses or the store has nothing saved in it." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  from?: string;

  @ApiPropertyOptional({ description: "Also ask the Designer for pictures. For the whole site: only where a picture setting is empty. With `group`: that group's pictures, replacing what is there. Each picture uses credits of its own.", default: false })
  @IsOptional()
  @IsBoolean()
  pictures?: boolean;
}
