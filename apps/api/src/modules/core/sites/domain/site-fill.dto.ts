/** A run of the fill action on a store's site (docs/features/sites/fill.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { FILL_ERRORS, FILL_NOTE_MAX, FILL_STATUSES, type FillError, type FillStatus, PROPOSAL_STATES, type ProposalState } from "./site-fill-rules";
import { PICTURE_ERRORS, type PictureError } from "./drawn-picture-rules";
import { PRODUCT_PHOTOS_MAX } from "@/modules/core/team/team.module";
import { VIDEO_ERRORS, type VideoError } from "./site-video-rules";

export class SiteFillVideoDto {
  @ApiProperty({ example: "home.film.video", description: "The setting the video is for." })
  path!: string;

  @ApiProperty({ format: "uuid", description: "The Videographer's task that makes it: `task_work` says how it goes, a person reviews it like any draft, and `store_saveSite` puts it in its place." })
  taskId!: string;
}

export class SiteFillDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: FILL_STATUSES, enumName: "SiteFillStatus", description: "`queued` and `working`: it is running, and the site is not to be edited meanwhile. `done`: the site's settings hold what it wrote. `failed`: nothing was written; when changes were asked for on a proposal (`store_fillAgain`), that proposal is `open` again as it was." })
  status!: FillStatus;

  @ApiProperty({ example: "essential", description: "The template it was for." })
  template!: string;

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

  @ApiProperty({ type: [SiteFillVideoDto], description: "The videos the Videographer was asked for: one for each place the template is drawn around a film (`videos` in `store_startFill`). Each is made after this run ends, with credits of its own, and is in the store only once a person puts it there. In `store_fill`, every video the store's places still wait on, whichever run asked for it." })
  videos!: SiteFillVideoDto[];

  @ApiProperty({ enum: VIDEO_ERRORS, enumName: "SiteVideoError", nullable: true, description: "Why a video was not asked for, as a key; null otherwise. `photo_missing`: the store has no published product with a photo to make it from." })
  videoError!: VideoError | null;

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

export class SiteFillCostQuery {
  @ApiPropertyOptional({ description: "Only this group of settings; left out: the whole site." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  group?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: PRODUCT_PHOTOS_MAX, description: "How many photos the person picked for the films (`videoPhotos` in `store_fillSite`). Left out or 0: the product's own are used." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(PRODUCT_PHOTOS_MAX)
  photos?: number;

  @ApiPropertyOptional({ description: "As `fresh` in `store_fillSite`." })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === "true")
  @IsBoolean()
  fresh?: boolean;
}

export class SiteFillCostDto {
  @ApiProperty({ type: Number, nullable: true, description: "The most the Web designer's texts and choices may take, in credits; 0 when there is nothing to write, null when it cannot be worked out now." })
  texts!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The most the pictures may take, asked for with `pictures`; 0 when no place needs one, null when none can be made now." })
  pictures!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The most the films may take, asked for with `videos`: each is charged to its own task when it is made. 0 when no place needs one, null when none would be made (`videoError`)." })
  videos!: number | null;

  @ApiProperty({ type: [String], example: ["home.story.picture"], description: "The settings a picture would be made for, with `pictures`." })
  picturePlaces!: string[];

  @ApiProperty({ description: "How many photos of the product a film can be made from; 0 when none can be made now." })
  photosMax!: number;

  @ApiProperty({ enum: VIDEO_ERRORS, enumName: "SiteVideoError", nullable: true, description: "Why no film would be made, as a key; null otherwise. `photo_missing`: ask for photos of the product (`videoPhotos`)." })
  videoError!: VideoError | null;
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

  @ApiPropertyOptional({ description: "Also ask the Videographer for the films the template is drawn around, each from the template's own plan and the photos of the store's first product. For the whole site: only where the setting is empty. Never one that is already being made or waits to be looked at. Each is a task of its own with credits of its own, and costs far more than a picture. Nothing for a template with no such film." })
  @IsOptional()
  @IsBoolean()
  videos?: boolean;

  @ApiPropertyOptional({ description: "A draft made anew (\"Draft again\"): every text and choice written differently from what is there now, and with `pictures` the pictures the team made drawn again (one the person uploaded is kept). It also takes the place of a proposal that waits, which is open again if this run fails." })
  @IsOptional()
  @IsBoolean()
  fresh?: boolean;

  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: PRODUCT_PHOTOS_MAX, description: "Photos of the product, pictures of the workspace, for a store that shows no product with a photo yet. The first is put where the template shows a picture while it has no film, when that place is empty; with `videos` the films are made from them, in place of the photos of the store's first published product." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRODUCT_PHOTOS_MAX)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  videoPhotos?: string[];
}
