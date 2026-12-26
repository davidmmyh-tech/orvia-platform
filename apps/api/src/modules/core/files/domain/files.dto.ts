import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { LogoSlot, PhotoLabel, WorkspaceFileKind } from "@/generated/prisma/enums";
import { FILE_DESCRIPTION_MAX, FILE_NAME_MAX, FILE_VARIANTS, type FileVariant, HIDDEN_KINDS, LOGO_SLOTS, PHOTO_LABELS, UPLOAD_KINDS, type UploadKind } from "./file-rules";

export const FILES_PAGE_SIZE = 50;

/** Every kind a person sees: variants come with their file, and a channel's pictures with its channel. */
export const LISTED_KINDS = Object.values(WorkspaceFileKind).filter((kind) => !(HIDDEN_KINDS as readonly string[]).includes(kind));

export class UploadFileDto {
  @ApiProperty({ enum: UPLOAD_KINDS, enumName: "UploadKind", description: "`logo`: PNG or WebP. `photo`: JPEG, PNG or WebP." })
  @IsIn(UPLOAD_KINDS)
  kind: UploadKind;

  @ApiPropertyOptional({ enum: LogoSlot, enumName: "LogoSlot", description: "A logo: which one. Needed with `logo`; the logo already there is replaced. Not for photos." })
  @IsOptional()
  @IsIn(LOGO_SLOTS)
  slot?: LogoSlot;

  @ApiPropertyOptional({ enum: PhotoLabel, enumName: "PhotoLabel", description: "A photo: what it shows." })
  @IsOptional()
  @IsIn(PHOTO_LABELS)
  label?: PhotoLabel;

  @ApiPropertyOptional({ format: "uuid", description: "A photo: the product of this workspace's brief it shows." })
  @IsOptional()
  @IsUUID()
  productId?: string;
}

const given = (_: unknown, value: unknown) => value !== null && value !== undefined;
const trimmed = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

/** What can be changed on a stored file. A field left out stays as it is; null clears it. */
export class UpdateFileDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: FILE_NAME_MAX, description: "What people call it. Any listed file. Empty is null.", example: "Classic tote, front" })
  @Transform(trimmed)
  @ValidateIf(given)
  @IsString()
  @MaxLength(FILE_NAME_MAX)
  name?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: FILE_DESCRIPTION_MAX, description: "What it shows, in the person's words. Any listed file. Empty is null.", example: "The tote on a white table, seen from the front." })
  @Transform(trimmed)
  @ValidateIf(given)
  @IsString()
  @MaxLength(FILE_DESCRIPTION_MAX)
  description?: string | null;

  @ApiPropertyOptional({ enum: PhotoLabel, enumName: "PhotoLabel", nullable: true, description: "A photo only: what it shows." })
  @ValidateIf(given)
  @IsIn(PHOTO_LABELS)
  label?: PhotoLabel | null;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "A photo only: the product of the brief it shows." })
  @ValidateIf(given)
  @IsUUID()
  productId?: string | null;
}

/** The multipart body, for the API reference: `kind` and the file itself. */
export class UploadFileBodyDto extends UploadFileDto {
  @ApiProperty({ type: "string", format: "binary", description: "One image, at most 10 MB. Its type is read from its content, not its name." })
  file: unknown;
}

export class ListFilesDto {
  @ApiPropertyOptional({ enum: ["1"], description: "`1`: only what is a picture (photos, logos and designs), for a place that takes nothing else. Ignored beside `kind`." })
  @IsOptional()
  @IsIn(["1"])
  pictures?: "1";

  @ApiPropertyOptional({ enum: LISTED_KINDS, description: "Only this kind." })
  @IsOptional()
  @IsIn(LISTED_KINDS)
  kind?: WorkspaceFileKind;

  @ApiPropertyOptional({ enum: PhotoLabel, enumName: "PhotoLabel", description: "Only photos with this label." })
  @IsOptional()
  @IsIn(PHOTO_LABELS)
  label?: PhotoLabel;

  @ApiPropertyOptional({ format: "uuid", description: "Only photos of this product." })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ maxLength: 100, description: "Only files whose name contains this, whatever the case. A file with no name is never found by it.", example: "tote" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class FileContentQueryDto {
  @ApiPropertyOptional({ enum: FILE_VARIANTS, enumName: "FileVariant", description: "A smaller version in place of the file itself." })
  @IsOptional()
  @IsIn(FILE_VARIANTS)
  variant?: FileVariant;

  @ApiPropertyOptional({ enum: ["1"], description: "`1`: sent as a download, with the file's name." })
  @IsOptional()
  @IsIn(["1"])
  download?: "1";
}

export class WorkspaceFileDto {
  @ApiProperty({ format: "uuid" }) id: string;

  @ApiProperty({ enum: WorkspaceFileKind, enumName: "WorkspaceFileKind" }) kind: WorkspaceFileKind;

  @ApiProperty({ type: String, nullable: true, description: "What people call it: the name it was uploaded with until someone changes it (`files_update`). One the team made is named by its title, or by what was asked for. Null when it has no name.", example: "classic-tote.jpg" })
  name: string | null;

  @ApiProperty({ type: String, nullable: true, description: "What it shows, in a person's words. Null: not said.", example: "The tote on a white table, seen from the front." })
  description: string | null;

  @ApiProperty({ example: "image/jpeg" }) mimeType: string;

  @ApiProperty({ description: "What it takes in storage, in bytes: the file and its variants.", example: 1_482_113 })
  sizeBytes: number;

  @ApiProperty({ type: Number, nullable: true, example: 2400 }) width: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 1600 }) height: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "A video: how long it is, in milliseconds. Null for anything else.", example: 15_000 })
  durationMs: number | null;

  @ApiProperty({ description: "A thumbnail can be asked for (`variant=thumbnail`)." }) hasThumbnail: boolean;

  @ApiProperty({ type: String, nullable: true, description: "Who uploaded it. Null once that person is deleted, and for files the team made.", example: "Test Owner" })
  uploadedByName: string | null;

  @ApiProperty({ type: String, format: "date-time" }) createdAt: Date;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "A file the team made and nobody saved yet: when it is deleted. It does not count in storage until it is saved (`files_keep`). Null: kept." })
  expiresAt: Date | null;

  @ApiProperty({ enum: LogoSlot, enumName: "LogoSlot", nullable: true, description: "A logo: which one." }) logoSlot: LogoSlot | null;

  @ApiProperty({ enum: PhotoLabel, enumName: "PhotoLabel", nullable: true, description: "A photo: what it shows, when said." }) photoLabel: PhotoLabel | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "A photo: the product it shows." }) productId: string | null;
}

export class WorkspaceFilesPageDto {
  @ApiProperty({ type: [WorkspaceFileDto], description: "Newest first." })
  items: WorkspaceFileDto[];

  @ApiProperty({ example: 42 }) total: number;

  @ApiProperty({ example: 1 }) page: number;

  @ApiProperty({ example: FILES_PAGE_SIZE }) pageSize: number;

  @ApiProperty({ description: "What this workspace's files take in storage, in bytes.", example: 52_428_800 })
  workspaceBytes: number;

  @ApiProperty({ description: "The caller may upload and delete (the account's owner and admins)." })
  canManage: boolean;
}
