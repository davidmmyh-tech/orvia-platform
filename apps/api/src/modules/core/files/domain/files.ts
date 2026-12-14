import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import type { WorkspaceFileKind } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ProviderError } from "@/infra/providers/provider-error";
import { FILE_STORAGE, type FileStorage, StorageErrorCode } from "@/infra/providers/storage/file-storage.port";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { ACCEPTED_TYPES, cleanFileName, downloadName, type FileVariant, MAX_UPLOAD_BYTES, sniffImageType, storageKeyOf, type UploadKind } from "./file-rules";
import { FILES_PAGE_SIZE, type WorkspaceFileDto, type WorkspaceFilesPageDto } from "./files.dto";
import { FilesEvent } from "./files.events";
import { processImage, UnreadableImage } from "./image-processing";

const closed = () => new AppException(ErrorCode.files_closed, HttpStatus.FORBIDDEN, "Files are off (flag brand_assets)");
export const fileTooLarge = () => new AppException(ErrorCode.file_too_large, HttpStatus.PAYLOAD_TOO_LARGE, "The file is larger than 10 MB");
const unsupported = () => new AppException(ErrorCode.file_type_unsupported, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "The file's content is not a type this kind takes");
const unreadable = () => new AppException(ErrorCode.file_unreadable, HttpStatus.UNPROCESSABLE_ENTITY, "The image could not be read");
const missing = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "file", rule: "isNotEmpty" }]);
const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such file in this workspace");
const storageDown = () => new AppException(ErrorCode.storage_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "File storage could not be reached");

const fileSelect = {
  id: true,
  kind: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  width: true,
  height: true,
  createdAt: true,
  uploadedBy: { select: { name: true } },
  variants: { where: { status: "ready" }, select: { sizeBytes: true } },
} as const satisfies Prisma.WorkspaceFileSelect;
type FileRow = Prisma.WorkspaceFileGetPayload<{ select: typeof fileSelect }>;

const toDto = (row: FileRow): WorkspaceFileDto => ({
  id: row.id,
  kind: row.kind,
  name: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes + row.variants.reduce((sum, variant) => sum + variant.sizeBytes, 0),
  width: row.width,
  height: row.height,
  hasThumbnail: row.variants.length > 0,
  uploadedByName: row.uploadedBy?.name ?? null,
  createdAt: row.createdAt,
});

/** A blob ready to send, with what the response says about it. */
export interface OpenedFile {
  stream: Readable;
  sizeBytes: number;
  mimeType: string;
  downloadName: string;
}

export interface UploadInput {
  workspaceId: string;
  accountId: string;
  userId: string;
  kind: UploadKind;
  /** The file as received, whole. Its declared type and name are not trusted. */
  bytes: Buffer | undefined;
  originalName?: string;
}

/**
 * A workspace's files (docs/features/files-and-storage.md): uploads now, and the files the team
 * makes later. Who may call what is the controllers' job. A file's name and bytes are never logged.
 */
@Injectable()
export class Files {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Files.name);
  }

  /** The switch for adding and deleting files. Off: files already stored are still listed and served. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("brand_assets"))) throw closed();
  }

  /**
   * Stores an upload: its type read from its content, re-encoded without metadata, with a
   * thumbnail. The space is taken in the same transaction that checks the limit, before a byte
   * is written, so two uploads at once cannot pass the limit together.
   */
  async upload(input: UploadInput): Promise<WorkspaceFileDto> {
    const { workspaceId, accountId, userId, kind } = input;
    if (!input.bytes || input.bytes.length === 0) throw missing();
    if (input.bytes.length > MAX_UPLOAD_BYTES) throw fileTooLarge();
    const type = sniffImageType(input.bytes);
    if (!type || !ACCEPTED_TYPES[kind].includes(type)) throw unsupported();

    const { original, thumbnail } = await processImage(input.bytes, type).catch((error: unknown) => {
      if (error instanceof UnreadableImage) throw unreadable();
      throw error;
    });
    const fileId = randomUUID();
    const thumbnailId = randomUUID();
    const keys = { original: storageKeyOf(workspaceId, fileId, original.type), thumbnail: storageKeyOf(workspaceId, thumbnailId, thumbnail.type) };
    const totalBytes = original.bytes.length + thumbnail.bytes.length;
    const base = { workspaceId, uploadedById: userId, status: "uploading" as const, createdAt: this.clock.now() };

    await this.prisma.$transaction(async (tx) => {
      await this.entitlements.checkStorage(tx, accountId, totalBytes);
      await tx.workspaceFile.create({
        data: {
          ...base,
          id: fileId,
          kind,
          storageKey: keys.original,
          originalName: cleanFileName(input.originalName),
          mimeType: original.type,
          sizeBytes: original.bytes.length,
          sha256: original.sha256,
          width: original.width,
          height: original.height,
        },
      });
      await tx.workspaceFile.create({
        data: {
          ...base,
          id: thumbnailId,
          kind: "variant",
          parentId: fileId,
          storageKey: keys.thumbnail,
          mimeType: thumbnail.type,
          sizeBytes: thumbnail.bytes.length,
          sha256: thumbnail.sha256,
          width: thumbnail.width,
          height: thumbnail.height,
        },
      });
      await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { increment: totalBytes } } });
    });

    try {
      await this.storage.put(keys.original, original.bytes);
      await this.storage.put(keys.thumbnail, thumbnail.bytes);
    } catch (error) {
      await this.giveUp(workspaceId, [fileId, thumbnailId], totalBytes);
      const errorCode = error instanceof ProviderError ? error.errorCode : "unknown";
      this.logger.error({ event: FilesEvent.uploadFailed, workspaceId, fileId, userId, kind, errorCode }, "Upload failed: storage did not take the file");
      await this.counters.add("uploads_failed");
      throw storageDown();
    }

    const { count } = await this.prisma.workspaceFile.updateMany({ where: { id: { in: [fileId, thumbnailId] }, status: "uploading" }, data: { status: "ready" } });
    // The workspace was deleted while the file was being written: its rows went with it, and the database queued the blobs for removal.
    if (count === 0) throw notFound();
    this.logger.info({ event: FilesEvent.uploaded, workspaceId, fileId, userId, kind, mimeType: original.type, sizeBytes: totalBytes }, "File uploaded");
    await this.counters.add("uploads_done");
    return toDto(await this.prisma.workspaceFile.findUniqueOrThrow({ where: { id: fileId }, select: fileSelect }));
  }

  async list(workspaceId: string, canManage: boolean, filter: { kind?: WorkspaceFileKind; page?: number }): Promise<WorkspaceFilesPageDto> {
    const page = filter.page ?? 1;
    const where: Prisma.WorkspaceFileWhereInput = { workspaceId, status: "ready", kind: filter.kind ?? { not: "variant" } };
    const [rows, total, workspace] = await Promise.all([
      this.prisma.workspaceFile.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * FILES_PAGE_SIZE, take: FILES_PAGE_SIZE, select: fileSelect }),
      this.prisma.workspaceFile.count({ where }),
      this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { storageBytes: true } }),
    ]);
    return { items: rows.map(toDto), total, page, pageSize: FILES_PAGE_SIZE, workspaceBytes: Number(workspace.storageBytes), canManage };
  }

  /** The file's bytes, or those of one of its variants. A variant it does not have is `not_found`. */
  async open(workspaceId: string, fileId: string, variant?: FileVariant): Promise<OpenedFile> {
    const file = await this.prisma.workspaceFile.findFirst({
      where: { id: fileId, workspaceId, status: "ready", kind: { not: "variant" } },
      select: { id: true, storageKey: true, mimeType: true, originalName: true, variants: { where: { status: "ready" }, select: { storageKey: true, mimeType: true }, take: 1 } },
    });
    if (!file) throw notFound();
    // One variant exists today (the thumbnail), so asking for a variant means that one.
    const target = variant ? file.variants[0] : file;
    if (!target) throw notFound();
    try {
      const blob = await this.storage.get(target.storageKey);
      return { stream: blob.stream, sizeBytes: blob.sizeBytes, mimeType: target.mimeType, downloadName: downloadName(file.originalName, file.id, target.mimeType) };
    } catch (error) {
      // A row with no blob: to the person it is a file that is not there.
      if (error instanceof ProviderError && error.errorCode === StorageErrorCode.notFound) throw notFound();
      throw storageDown();
    }
  }

  /**
   * Deletes a file with its variants. The rows go and the space is given back at once; the
   * database queues each blob for removal (storage_deletions), and a job removes them.
   */
  async remove(workspaceId: string, fileId: string, userId: string): Promise<void> {
    const freed = await this.prisma.$transaction(async (tx) => {
      // The workspace row is locked, so its running total and its files change together.
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      const file = await tx.workspaceFile.findFirst({
        where: { id: fileId, workspaceId, status: "ready", kind: { not: "variant" } },
        select: { sizeBytes: true, variants: { select: { sizeBytes: true, status: true } } },
      });
      if (!file) throw notFound();
      // A failed variant already gave its space back.
      const bytes = file.sizeBytes + file.variants.filter((variant) => variant.status !== "failed").reduce((sum, variant) => sum + variant.sizeBytes, 0);
      await tx.workspaceFile.delete({ where: { id: fileId } });
      await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { decrement: bytes } } });
      return bytes;
    });
    this.logger.info({ event: FilesEvent.deleted, workspaceId, fileId, userId, sizeBytes: freed }, "File deleted");
  }

  /** An upload that storage did not take: its rows are marked failed and its space given back. */
  private async giveUp(workspaceId: string, ids: string[], bytes: number): Promise<void> {
    await this.prisma
      .$transaction(async (tx) => {
        const { count } = await tx.workspaceFile.updateMany({ where: { id: { in: ids }, status: "uploading" }, data: { status: "failed" } });
        if (count === ids.length) await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { decrement: bytes } } });
      })
      // Left as `uploading`: the hourly sweep gives the space back.
      .catch(() => undefined);
  }
}
