import { Injectable } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { MAX_DELETE_ATTEMPTS } from "./storage-cleanup";

const DAYS = 30;
export const STORAGE_WORKSPACES_PAGE = 25;

export class StorageCheckDto {
  @ApiProperty({ format: "date-time" }) startedAt: Date;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Null while it runs." }) finishedAt: Date | null;
  @ApiProperty({ description: "Blobs seen in storage.", example: 1204 }) blobs: number;
  @ApiProperty({ description: "Blobs with no row.", example: 2 }) orphans: number;
  @ApiProperty({ example: 2 }) orphansRemoved: number;
  @ApiProperty({ description: "Too many blobs had no row (more than 20 and more than half), so none were removed: a person decides." }) held: boolean;
  @ApiProperty({ description: "Ready files with no blob.", example: 0 }) missing: number;
  @ApiProperty({ type: [String], description: "The ids of the first 100 of them." }) missingFileIds: string[];
  @ApiProperty({ description: "Writes that never finished, cleared.", example: 0 }) tmpCleared: number;
  @ApiProperty({ type: String, nullable: true, description: "Set when the check itself failed.", example: null }) errorCode: string | null;
  @ApiProperty({ description: "Started by staff, not by the nightly run." }) byStaff: boolean;
}

export class StorageNumbersDto {
  @ApiProperty({ description: "Bytes every workspace's kept files take, thumbnails included. Made files nobody saved yet are not in it.", example: 5368709120 }) totalBytes: number;
  @ApiProperty({ description: "Files the team made that nobody saved yet: temporary, deleted on their day.", example: 12 }) unsavedFiles: number;
  @ApiProperty({ description: "Bytes those take, thumbnails included.", example: 31457280 }) unsavedBytes: number;
  @ApiProperty({ description: "Stored files, not counting thumbnails.", example: 812 }) files: number;
  @ApiProperty({ description: "Workspaces that keep at least one file.", example: 31 }) workspaces: number;
  @ApiProperty({ description: "Uploads being written now.", example: 0 }) uploading: number;
  @ApiProperty({ description: "Uploads that failed, kept 7 days.", example: 1 }) failedUploads: number;
  @ApiProperty({ description: "Deleted files' blobs waiting to be removed.", example: 0 }) deletionsQueued: number;
  @ApiProperty({ description: "Of those, the ones that could not be removed after every try.", example: 0 }) deletionsStuck: number;
  @ApiProperty({ description: "Account exports being prepared now.", example: 0 }) exportsInProgress: number;
  @ApiProperty({ description: "Account exports that failed and were not asked for again.", example: 0 }) exportsFailed: number;
  @ApiProperty({ description: "Uploads stored in the last 30 days.", example: 240 }) uploadsDone: number;
  @ApiProperty({ description: "Uploads that failed or never finished in the last 30 days.", example: 3 }) uploadsFailed: number;
  @ApiProperty({ description: "Tries to remove a blob that failed in the last 30 days.", example: 0 }) blobDeletesFailed: number;
  @ApiProperty({ description: "Uploads refused because the account's storage was full, in the last 30 days.", example: 5 }) refusedFull: number;
  @ApiProperty({ description: "The days the counts cover.", example: 30 }) days: number;
  @ApiProperty({ type: StorageCheckDto, nullable: true, description: "The last check of storage against the database." }) lastCheck: StorageCheckDto | null;
}

export class WorkspaceStorageDto {
  @ApiProperty({ format: "uuid" }) workspaceId: string;
  @ApiProperty({ example: "Test Business 1" }) workspaceName: string;
  @ApiProperty({ format: "uuid" }) accountId: string;
  @ApiProperty({ description: "Bytes its files take, thumbnails included.", example: 104857600 }) bytes: number;
  @ApiProperty({ description: "Its stored files, not counting thumbnails.", example: 42 }) files: number;
}

export class WorkspaceStoragePageDto {
  @ApiProperty({ type: [WorkspaceStorageDto], description: "The workspaces that take the most, first." }) items: WorkspaceStorageDto[];
  @ApiProperty({ example: 31 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: STORAGE_WORKSPACES_PAGE }) pageSize: number;
}

/** Storage as staff see it (files-and-storage.md, Admin): totals, what is stuck, and the last check. Counts and ids only. */
@Injectable()
export class StorageNumbers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: DailyCounters,
  ) {}

  async numbers(): Promise<StorageNumbersDto> {
    const files = { status: "ready", kind: { not: "variant" } } as const;
    const [unsaved, total, fileCount, workspaces, uploading, failedUploads, deletionsQueued, deletionsStuck, exportsInProgress, exportsFailed, counts, check] = await Promise.all([
      this.prisma.workspaceFile.groupBy({ by: ["kind"], where: { status: "ready", expiresAt: { not: null } }, _count: true, _sum: { sizeBytes: true } }),
      this.prisma.workspace.aggregate({ _sum: { storageBytes: true } }),
      this.prisma.workspaceFile.count({ where: files }),
      this.prisma.workspace.count({ where: { files: { some: files } } }),
      this.prisma.workspaceFile.count({ where: { status: "uploading", kind: { not: "variant" } } }),
      this.prisma.workspaceFile.count({ where: { status: "failed", kind: { not: "variant" } } }),
      this.prisma.storageDeletion.count(),
      this.prisma.storageDeletion.count({ where: { attempts: { gte: MAX_DELETE_ATTEMPTS } } }),
      this.prisma.accountExport.count({ where: { status: { in: ["queued", "building"] } } }),
      this.prisma.accountExport.count({ where: { status: "failed" } }),
      this.counters.read(DAYS),
      this.prisma.storageCheck.findFirst({ orderBy: { startedAt: "desc" } }),
    ]);
    const sum = (series: number[]) => series.reduce((all, value) => all + value, 0);
    return {
      totalBytes: Number(total._sum.storageBytes ?? 0),
      unsavedFiles: unsaved.filter((row) => row.kind !== "variant").reduce((all, row) => all + row._count, 0),
      unsavedBytes: unsaved.reduce((all, row) => all + (row._sum.sizeBytes ?? 0), 0),
      files: fileCount,
      workspaces,
      uploading,
      failedUploads,
      deletionsQueued,
      deletionsStuck,
      exportsInProgress,
      exportsFailed,
      uploadsDone: sum(counts.series.uploads_done),
      uploadsFailed: sum(counts.series.uploads_failed),
      blobDeletesFailed: sum(counts.series.blob_deletes_failed),
      refusedFull: sum(counts.series.limit_refused_storage),
      days: DAYS,
      lastCheck: check && {
        startedAt: check.startedAt,
        finishedAt: check.finishedAt,
        blobs: check.blobs,
        orphans: check.orphans,
        orphansRemoved: check.orphansRemoved,
        held: check.held,
        missing: check.missing,
        missingFileIds: check.missingFileIds,
        tmpCleared: check.tmpCleared,
        errorCode: check.errorCode,
        byStaff: check.startedById !== null,
      },
    };
  }

  async workspaces(page: number): Promise<WorkspaceStoragePageDto> {
    const where = { storageBytes: { gt: 0 } };
    const [total, rows] = await Promise.all([
      this.prisma.workspace.count({ where }),
      this.prisma.workspace.findMany({
        where,
        orderBy: [{ storageBytes: "desc" }, { id: "asc" }],
        skip: (page - 1) * STORAGE_WORKSPACES_PAGE,
        take: STORAGE_WORKSPACES_PAGE,
        select: { id: true, name: true, accountId: true, storageBytes: true, _count: { select: { files: { where: { status: "ready", kind: { not: "variant" } } } } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({ workspaceId: row.id, workspaceName: row.name, accountId: row.accountId, bytes: Number(row.storageBytes), files: row._count.files })),
      total,
      page,
      pageSize: STORAGE_WORKSPACES_PAGE,
    };
  }
}
