/**
 * An account export as the API answers it: its status, when it is ready and until when it can be
 * downloaded (files-and-storage.md).
 */
import { ApiProperty } from "@nestjs/swagger";
import { AccountExportStatus } from "@/generated/prisma/enums";

export class AccountExportDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: AccountExportStatus, enumName: "AccountExportStatus", description: "`queued` and `building`: being prepared. `ready`: it can be downloaded until `expiresAt`. `failed`: ask again." })
  status: AccountExportStatus;
  @ApiProperty({ format: "date-time" }) createdAt: Date;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the ZIP is deleted. Set once ready." })
  expiresAt: Date | null;
  @ApiProperty({ type: Number, nullable: true, description: "The ZIP's size in bytes. Set once ready.", example: 48211045 })
  sizeBytes: number | null;
}

export class LatestExportDto {
  @ApiProperty({ type: AccountExportDto, nullable: true, description: "The account's newest export; null when it has none, or its last one has expired." })
  export: AccountExportDto | null;
}

interface ExportRow {
  id: string;
  status: AccountExportStatus;
  createdAt: Date;
  expiresAt: Date | null;
  sizeBytes: bigint | null;
}

export const toExport = (row: ExportRow): AccountExportDto => ({
  id: row.id,
  status: row.status,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
});
