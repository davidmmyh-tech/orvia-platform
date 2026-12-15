import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ProviderError } from "@/infra/providers/provider-error";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import { FilesEvent } from "./files.events";

export const FILES_CLEANUP_QUEUE = "files.cleanup";

/** Blobs removed in one run; the rest wait for the next minute. */
export const DRAIN_BATCH = 200;
/** After this many tries a blob is left queued for staff to look at. */
export const MAX_DELETE_ATTEMPTS = 20;
/** An upload still `uploading` after this long never finished. */
export const STALE_UPLOAD_MS = 60 * 60 * 1000;
/** A failed upload's row is kept this long, for staff to see, then deleted. */
export const FAILED_UPLOAD_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The worker's side of files (files-and-storage.md, Deleting): removes the blobs the database
 * queued, and tidies uploads that never finished. Safe to run from several workers at once:
 * removing a blob twice is not an error, and rows are claimed with SKIP LOCKED.
 */
@Injectable()
export class StorageCleanup {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorageCleanup.name);
  }

  /** Removes queued blobs, oldest first. A blob that cannot be removed stays queued and is tried again. */
  async drain(): Promise<{ removed: number; failed: number }> {
    let removed = 0;
    let failed = 0;
    await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; storage_key: string }>>`
          SELECT "id", "storage_key" FROM "storage_deletions" WHERE "attempts" < ${MAX_DELETE_ATTEMPTS}
          ORDER BY "queued_at" ASC LIMIT ${DRAIN_BATCH} FOR UPDATE SKIP LOCKED`;
        for (const row of rows) {
          try {
            await this.storage.delete(row.storage_key);
            await tx.storageDeletion.delete({ where: { id: row.id } });
            removed += 1;
          } catch (error) {
            failed += 1;
            const errorCode = error instanceof ProviderError ? error.errorCode : "unknown";
            await tx.storageDeletion.update({ where: { id: row.id }, data: { attempts: { increment: 1 }, lastError: errorCode } });
            this.logger.warn({ event: FilesEvent.blobRemoveFailed, deletionId: row.id, errorCode }, "A deleted file's blob could not be removed; it will be tried again");
          }
        }
      },
      { timeout: 60_000 },
    );
    if (removed > 0 || failed > 0) this.logger.info({ event: FilesEvent.blobsRemoved, removed, failed }, "Removed deleted files' blobs");
    if (failed > 0) await this.counters.add("blob_deletes_failed", failed);
    return { removed, failed };
  }

  /**
   * Uploads that never finished: their rows are marked failed and their space given back. Failed
   * rows older than a week are deleted (their blobs, if any were written, are queued by the database).
   */
  async sweep(): Promise<{ stale: number; deleted: number }> {
    const now = this.clock.now();
    const staleBefore = new Date(now.getTime() - STALE_UPLOAD_MS);
    const stale = await this.prisma.$transaction(async (tx) => {
      // A made file nobody saved (expires_at set) was never counted, so it gives no space back.
      const rows = await tx.$queryRaw<Array<{ id: string; workspace_id: string; size_bytes: number }>>`
        SELECT "id", "workspace_id", CASE WHEN "expires_at" IS NULL THEN "size_bytes" ELSE 0 END AS "size_bytes" FROM "workspace_files" WHERE "status" = 'uploading' AND "created_at" < ${staleBefore} FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) return 0;
      await tx.workspaceFile.updateMany({ where: { id: { in: rows.map((row) => row.id) } }, data: { status: "failed" } });
      const byWorkspace = new Map<string, number>();
      for (const row of rows) byWorkspace.set(row.workspace_id, (byWorkspace.get(row.workspace_id) ?? 0) + row.size_bytes);
      for (const [workspaceId, bytes] of byWorkspace) await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { decrement: bytes } } });
      return rows.length;
    });
    const { count: deleted } = await this.prisma.workspaceFile.deleteMany({ where: { status: "failed", createdAt: { lt: new Date(now.getTime() - FAILED_UPLOAD_KEEP_MS) } } });
    if (stale > 0) await this.counters.add("uploads_failed", stale);
    if (stale > 0 || deleted > 0) this.logger.info({ event: FilesEvent.swept, stale, deleted }, "Swept unfinished uploads");
    return { stale, deleted };
  }
}
