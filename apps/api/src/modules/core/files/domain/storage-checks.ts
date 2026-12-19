import { InjectQueue } from "@nestjs/bullmq";
import { Inject, Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError } from "@/infra/providers/provider-error";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import type { StorageCheck } from "@/generated/prisma/client";
import { FilesEvent } from "./files.events";
import { FILES_CLEANUP_QUEUE, MAX_DELETE_ATTEMPTS } from "./storage-cleanup";

/** Where blobs with a row live: a workspace's files, accounts' exports, and the public copies of stores' pictures (sites/pictures.md). Nothing else is looked at. */
export const CHECKED_PREFIXES = ["workspaces/", "exports/", "public/"] as const;
/** A half-written blob older than this is a write that never finished. */
export const UNFINISHED_AFTER_MS = 24 * 60 * 60 * 1000;
/** A file this new may still be on its way to storage: not reported as missing. */
export const MISSING_GRACE_MS = 10 * 60 * 1000;
/** The ids of files with no blob that one check keeps, for staff. The count is always whole. */
export const MISSING_IDS_KEPT = 100;
/**
 * Blobs with no row are removed, unless there are suspiciously many: more than 20 and more than
 * half of all blobs. That is what a database restored from an old backup, or pointed at the wrong
 * storage, looks like, and removing them could not be undone. The check then holds, and staff decide.
 */
export const HOLD = { above: 20, share: 0.5 } as const;

const CHUNK = 1_000;
const chunks = <T>(items: T[]): T[][] => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK));

/** Whether blobs with no row are too many to remove without a person looking first. Pure. */
export const shouldHold = (orphans: number, blobs: number): boolean => orphans > HOLD.above && orphans > blobs * HOLD.share;

/**
 * The nightly check of storage against the database (files-and-storage.md, The nightly check):
 * removes blobs with no row, reports rows with no blob, and clears writes that never finished.
 * A row is always written before its blob, and a deleted row's key waits in `storage_deletions`,
 * so a blob with neither belongs to nothing.
 */
@Injectable()
export class StorageChecks {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @InjectQueue(FILES_CLEANUP_QUEUE) private readonly queue: Queue,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorageChecks.name);
  }

  /** `force`: remove blobs with no row even when the check would hold (staff looked and decided). */
  async run(options: { startedById?: string | null; force?: boolean } = {}): Promise<StorageCheck> {
    const startedAt = this.clock.now();
    const check = await this.prisma.storageCheck.create({ data: { startedAt, startedById: options.startedById ?? null } });
    try {
      const tmpCleared = await this.storage.clearUnfinished(UNFINISHED_AFTER_MS, startedAt.getTime());
      const keys = (await Promise.all(CHECKED_PREFIXES.map((prefix) => this.storage.list(prefix)))).flat();

      const orphans: string[] = [];
      for (const part of chunks(keys)) {
        const where = { storageKey: { in: part } };
        const select = { storageKey: true } as const;
        const known = new Set(
          (await Promise.all([this.prisma.workspaceFile.findMany({ where, select }), this.prisma.accountExport.findMany({ where, select }), this.prisma.storageDeletion.findMany({ where, select })]))
            .flat()
            .map((row) => row.storageKey),
        );
        // A public copy is known by its store's row, which lists the keys made for it; a deleted store's copies have none.
        for (const row of await this.prisma.storePublicPicture.findMany({ where: { keys: { hasSome: part } }, select: { keys: true } })) for (const key of row.keys) known.add(key);
        orphans.push(...part.filter((key) => !known.has(key)));
      }
      const held = !options.force && shouldHold(orphans.length, keys.length);
      let orphansRemoved = 0;
      if (!held) {
        for (const key of orphans) {
          // One that cannot be removed now is found again by the next check.
          await this.storage.delete(key).then(
            () => (orphansRemoved += 1),
            () => undefined,
          );
        }
      }

      const stored = new Set(keys);
      const before = new Date(startedAt.getTime() - MISSING_GRACE_MS);
      const missingFileIds: string[] = [];
      let missing = 0;
      let after: string | undefined;
      for (;;) {
        const page = await this.prisma.workspaceFile.findMany({
          where: { status: "ready", createdAt: { lt: before } },
          orderBy: { id: "asc" },
          take: CHUNK,
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
          select: { id: true, storageKey: true },
        });
        if (page.length === 0) break;
        after = page.at(-1)!.id;
        for (const file of page) {
          if (stored.has(file.storageKey)) continue;
          missing += 1;
          if (missingFileIds.length < MISSING_IDS_KEPT) missingFileIds.push(file.id);
        }
      }

      const done = await this.prisma.storageCheck.update({
        where: { id: check.id },
        data: { finishedAt: this.clock.now(), blobs: keys.length, orphans: orphans.length, orphansRemoved, held, missing, missingFileIds, tmpCleared },
      });
      const counts = { checkId: check.id, blobs: keys.length, orphans: orphans.length, orphansRemoved, held, missing, tmpCleared };
      if (held || missing > 0) this.logger.warn({ event: FilesEvent.storageChecked, ...counts }, "Storage check found something for staff to look at");
      else this.logger.info({ event: FilesEvent.storageChecked, ...counts }, "Storage checked");
      return done;
    } catch (error) {
      const errorCode = error instanceof ProviderError ? error.errorCode : "check_failed";
      this.logger.error({ event: FilesEvent.storageCheckFailed, checkId: check.id, errorCode }, "Storage check failed");
      return this.prisma.storageCheck.update({ where: { id: check.id }, data: { finishedAt: this.clock.now(), errorCode } });
    }
  }

  latest(): Promise<StorageCheck | null> {
    return this.prisma.storageCheck.findFirst({ orderBy: { startedAt: "desc" } });
  }

  /** Staff start a check now; the worker runs it. `force` removes blobs with no row whatever their number. */
  async requestRun(staffId: string, force: boolean): Promise<void> {
    await this.audit.record({ actor: { type: "staff", id: staffId }, action: AuditAction.storageCheckRequested, target: { type: AuditTarget.storage, id: "storage" }, after: { force } });
    await this.queue.add("check", { startedById: staffId, force }, { attempts: 1, removeOnComplete: true, removeOnFail: 20 });
    this.logger.info({ event: FilesEvent.storageCheckRequested, staffId, force }, "Storage check requested");
  }

  /** Blobs of deleted files that could not be removed after every try go back in line. Returns how many. */
  async retryStuckDeletions(staffId: string): Promise<number> {
    const { count } = await this.prisma.storageDeletion.updateMany({ where: { attempts: { gte: MAX_DELETE_ATTEMPTS } }, data: { attempts: 0 } });
    await this.audit.record({ actor: { type: "staff", id: staffId }, action: AuditAction.storageDeletionsRetried, target: { type: AuditTarget.storage, id: "storage" }, after: { count } });
    this.logger.info({ event: FilesEvent.deletionsRetried, staffId, count }, "Stuck blob removals put back in line");
    return count;
  }
}
