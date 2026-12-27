import { createHash, randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import type { LogoSlot, PhotoLabel, WorkspaceFileKind } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ProviderError } from "@/infra/providers/provider-error";
import { type BlobRange, FILE_STORAGE, type FileStorage, StorageErrorCode } from "@/infra/providers/storage/file-storage.port";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import {
  ACCEPTED_TYPES,
  CHANNEL_PICTURE_SIDE,
  CHAT_PICTURE_SIDE,
  cleanFileName,
  downloadName,
  type FileVariant,
  GLB_TYPE,
  HIDDEN_KINDS,
  type ImageType,
  isImageType,
  isMp4,
  madeFileExpiry,
  madeKeyOf,
  type MadeType,
  madeFileName,
  MAX_MADE_VIDEO_BYTES,
  MAX_UPLOAD_BYTES,
  MODEL_KINDS,
  parseRange,
  PICTURE_KINDS,
  sniffImageType,
  storageKeyOf,
  type UploadKind,
  VIDEO_KINDS,
  VIDEO_TYPE,
} from "./file-rules";
import { FILES_PAGE_SIZE, type WorkspaceFileDto, type WorkspaceFilesPageDto } from "./files.dto";
import { FilesEvent } from "./files.events";
import { describeImage, processImage, shrinkImage, UnreadableImage } from "./image-processing";
import { StorageSettings } from "./storage-settings";

const closed = () => new AppException(ErrorCode.files_closed, HttpStatus.FORBIDDEN, "Files are off (flag brand_assets)");
export const fileTooLarge = () => new AppException(ErrorCode.file_too_large, HttpStatus.PAYLOAD_TOO_LARGE, "The file is larger than 10 MB");
const unsupported = () => new AppException(ErrorCode.file_type_unsupported, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "The file's content is not a type this kind takes");
const unreadable = () => new AppException(ErrorCode.file_unreadable, HttpStatus.UNPROCESSABLE_ENTITY, "The image could not be read");
const missing = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "file", rule: "isNotEmpty" }]);
const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such file in this workspace");
const invalid = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);
const storageDown = () => new AppException(ErrorCode.storage_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "File storage could not be reached");

/**
 * The part of a file a request asked for (its `Range` header) is not in the file. Answered 416 with
 * the file's size, so the caller can say it in `Content-Range`. A player's own request, never a
 * person's: no text of its own, it is `validation_failed` on `range`.
 */
export class RangeNotSatisfiable extends AppException {
  constructor(readonly sizeBytes: number) {
    super(ErrorCode.validation_failed, HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE, "The range asked for is not in the file", [{ field: "range", rule: "unsatisfiable" }]);
  }
}

const fileSelect = {
  id: true,
  kind: true,
  originalName: true,
  description: true,
  mimeType: true,
  sizeBytes: true,
  width: true,
  height: true,
  durationMs: true,
  createdAt: true,
  logoSlot: true,
  photoLabel: true,
  productId: true,
  expiresAt: true,
  uploadedBy: { select: { name: true } },
  variants: { where: { status: "ready" }, select: { sizeBytes: true } },
} as const satisfies Prisma.WorkspaceFileSelect;
type FileRow = Prisma.WorkspaceFileGetPayload<{ select: typeof fileSelect }>;

const toDto = (row: FileRow): WorkspaceFileDto => ({
  id: row.id,
  kind: row.kind,
  name: row.originalName,
  description: row.description,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes + row.variants.reduce((sum, variant) => sum + variant.sizeBytes, 0),
  width: row.width,
  height: row.height,
  durationMs: row.durationMs,
  hasThumbnail: row.variants.length > 0,
  uploadedByName: row.uploadedBy?.name ?? null,
  createdAt: row.createdAt,
  logoSlot: row.logoSlot,
  photoLabel: row.photoLabel,
  productId: row.productId,
  expiresAt: row.expiresAt,
});

type Tx = Prisma.TransactionClient;

/** A blob ready to send, with what the response says about it. */
export interface OpenedFile {
  /** The whole blob, or with `range` only that part. */
  stream: Readable;
  /** The size of the whole blob, also when a part is sent. */
  sizeBytes: number;
  mimeType: string;
  downloadName: string;
  /** The part `stream` holds, when one was asked for: its first and last byte, both included. Left out: the whole blob. */
  range?: BlobRange;
}

/** What the team made, to store. A video comes with what cannot be read from its bytes here: its size, its length, and the picture shown before it plays. */
export type MadeFileInput = {
  workspaceId: string;
  userId: string | null;
  bytes: Buffer;
  /** What it is called in the workspace's files: its title, or what was asked for (madeFileName). */
  name?: string;
  /** A step on the way to a result: never listed, never saved. */
  working?: boolean;
} & ({ type: ImageType | typeof GLB_TYPE } | { type: typeof VIDEO_TYPE; /** A JPEG, PNG or WebP picture: the video's thumbnail is made from it. */ poster: Buffer; width: number; height: number; durationMs: number; /** It has sound (music, a voice). Left out: silent. */ sound?: boolean });

export interface UploadInput {
  workspaceId: string;
  accountId: string;
  userId: string;
  kind: UploadKind;
  /** A logo: which one. The logo already in the slot is replaced once the new one is stored. */
  slot?: LogoSlot;
  /** A photo: what it shows, and the product of the brief it shows. */
  label?: PhotoLabel;
  productId?: string;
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
    private readonly settings: StorageSettings,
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
    if (kind === "logo" && !input.slot) throw invalid("slot", "isNotEmpty");
    if (kind !== "logo" && input.slot) throw invalid("slot", "only_for_logos");
    if (kind !== "photo" && (input.label || input.productId)) throw invalid(input.label ? "label" : "productId", "only_for_photos");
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
      if (input.productId) await this.assertProduct(tx, workspaceId, input.productId);
      await this.entitlements.checkStorage(tx, accountId, totalBytes);
      await tx.workspaceFile.create({
        data: {
          ...base,
          id: fileId,
          kind,
          storageKey: keys.original,
          originalName: cleanFileName(input.originalName),
          logoSlot: input.slot ?? null,
          photoLabel: input.label ?? null,
          productId: input.productId ?? null,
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

    const count = await this.prisma.$transaction(async (tx) => {
      // A new logo takes its slot: the one that held it goes in the same step, so a workspace never shows two.
      if (input.slot) {
        await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
        const old = await tx.workspaceFile.findFirst({ where: { workspaceId, logoSlot: input.slot, status: "ready" }, select: { id: true } });
        if (old) await this.removeRow(tx, workspaceId, old.id);
      }
      return (await tx.workspaceFile.updateMany({ where: { id: { in: [fileId, thumbnailId] }, status: "uploading" }, data: { status: "ready" } })).count;
    });
    // The workspace was deleted while the file was being written: its rows went with it, and the database queued the blobs for removal.
    if (count === 0) throw notFound();
    this.logger.info({ event: FilesEvent.uploaded, workspaceId, fileId, userId, kind, mimeType: original.type, sizeBytes: totalBytes }, "File uploaded");
    await this.counters.add("uploads_done");
    return toDto(await this.prisma.workspaceFile.findUniqueOrThrow({ where: { id: fileId }, select: fileSelect }));
  }

  /**
   * Stores a file the team made: a picture with its thumbnail, a 3D model, or a video with its
   * poster as its thumbnail (its size and length are the caller's word: nothing here reads a video). It is temporary
   * (decided 2026-12-15): deleted after the days staff set unless someone saves it (`keep`), and
   * not counted in the account's storage until then, so making is never refused for space. Throws
   * `file_unreadable` for bytes that are not what the type says (a video's poster included),
   * `file_too_large` for a video above 200 MB, and `storage_unavailable` when storage did not take it.
   */
  async storeMade(input: MadeFileInput): Promise<WorkspaceFileDto> {
    const { workspaceId, bytes } = input;
    const type: MadeType = input.type;
    if (type === GLB_TYPE ? bytes.toString("latin1", 0, 4) !== "glTF" : type === VIDEO_TYPE ? !isMp4(bytes) : sniffImageType(bytes) !== type) throw unreadable();
    const video = input.type === VIDEO_TYPE ? { width: input.width, height: input.height, durationMs: input.durationMs } : null;
    const sound = input.type === VIDEO_TYPE && input.sound === true;
    if (video && bytes.length > MAX_MADE_VIDEO_BYTES) throw new AppException(ErrorCode.file_too_large, HttpStatus.PAYLOAD_TOO_LARGE, "The video is larger than 200 MB");
    if (video && !Object.values(video).every((value) => Number.isInteger(value) && value > 0)) throw unreadable();
    // The picture a thumbnail is made from: the file itself, or a video's poster.
    const source = input.type === VIDEO_TYPE ? input.poster : isImageType(type) ? bytes : null;
    const described = source
      ? await describeImage(source).catch((error: unknown) => {
          if (error instanceof UnreadableImage) throw unreadable();
          throw error;
        })
      : null;
    // What the file's own row says: a picture's size and hash are read from it, a video's size is given.
    const picture = described ? { thumbnail: described.thumbnail, width: video?.width ?? described.width, height: video?.height ?? described.height, sha256: video ? null : described.sha256 } : null;
    const fileId = randomUUID();
    const thumbnailId = randomUUID();
    const keys = { file: madeKeyOf(workspaceId, fileId, type), thumbnail: madeKeyOf(workspaceId, thumbnailId, "image/webp") };
    const ids = picture ? [fileId, thumbnailId] : [fileId];
    const totalBytes = bytes.length + (picture?.thumbnail.bytes.length ?? 0);
    const now = this.clock.now();
    const base = { workspaceId, uploadedById: input.userId, status: "uploading" as const, working: input.working ?? false, createdAt: now, expiresAt: madeFileExpiry(now, await this.settings.madeFileKeepDays()) };

    await this.prisma.$transaction(async (tx) => {
      await tx.workspaceFile.create({
        data: {
          ...base,
          id: fileId,
          kind: video ? "generated_video" : picture ? "generated_design" : "generated_model",
          storageKey: keys.file,
          originalName: madeFileName(input.name),
          mimeType: type,
          sizeBytes: bytes.length,
          sha256: picture?.sha256 ?? createHash("sha256").update(bytes).digest("hex"),
          width: picture?.width ?? null,
          height: picture?.height ?? null,
          durationMs: video?.durationMs ?? null,
          sound,
        },
      });
      if (picture) {
        const small = picture.thumbnail;
        await tx.workspaceFile.create({ data: { ...base, id: thumbnailId, kind: "variant", parentId: fileId, storageKey: keys.thumbnail, mimeType: small.type, sizeBytes: small.bytes.length, sha256: small.sha256, width: small.width, height: small.height } });
      }
    });
    try {
      await this.storage.put(keys.file, bytes);
      if (picture) await this.storage.put(keys.thumbnail, picture.thumbnail.bytes);
    } catch (error) {
      // Not counted in storage yet, so there is no space to give back.
      await this.giveUp(workspaceId, ids, 0);
      this.logger.error({ event: FilesEvent.uploadFailed, workspaceId, fileId, kind: "made", errorCode: error instanceof ProviderError ? error.errorCode : "unknown" }, "A made file was not stored");
      throw storageDown();
    }
    const { count } = await this.prisma.workspaceFile.updateMany({ where: { id: { in: ids }, status: "uploading" }, data: { status: "ready" } });
    if (count === 0) throw notFound();
    this.logger.info({ event: FilesEvent.made, workspaceId, fileId, mimeType: type, sizeBytes: totalBytes }, "Made file stored");
    return toDto(await this.prisma.workspaceFile.findUniqueOrThrow({ where: { id: fileId }, select: fileSelect }));
  }

  /**
   * Stores the picture of a post brought in from a channel (social-analytics.md, Pictures): its
   * type read from its content, encoded again and made small, with a thumbnail. It is never
   * listed, never counted in storage, and nobody saves or deletes it: it goes with its channel
   * (`removeChannelPictures`). Null: the bytes are not a picture we take. Throws
   * `storage_unavailable` when storage did not take it.
   */
  async storeChannelPicture(workspaceId: string, bytes: Buffer): Promise<string | null> {
    return this.storeHiddenPicture(workspaceId, bytes, "channel_picture", CHANNEL_PICTURE_SIDE);
  }

  /**
   * Stores a picture sent in a store's chat (sites/messages.md), the same way as a channel's:
   * read from its content, encoded again without its metadata, made small, with a thumbnail;
   * never listed nor counted. It is tied to its line by `attachChatPicture` and goes with it.
   * Null: the bytes are not a picture we take. Throws `storage_unavailable`.
   */
  async storeChatPicture(workspaceId: string, bytes: Buffer): Promise<string | null> {
    return this.storeHiddenPicture(workspaceId, bytes, "chat_picture", CHAT_PICTURE_SIDE);
  }

  /** Ties a chat's picture to its line, in the line's transaction: from then on it is deleted with it. */
  async attachChatPicture(tx: Tx, workspaceId: string, fileId: string, chatLineId: string): Promise<void> {
    await tx.workspaceFile.updateMany({ where: { id: fileId, workspaceId, kind: "chat_picture" }, data: { chatLineId } });
  }

  /** Deletes a chat's picture that no line took (the line was refused after it was stored). */
  async dropChatPicture(workspaceId: string, fileId: string): Promise<void> {
    await this.prisma.workspaceFile.deleteMany({ where: { id: fileId, workspaceId, kind: "chat_picture", chatLineId: null } });
  }

  /**
   * A picture sent in a support conversation (docs/features/support-chat.md), by the user or staff,
   * kept in the conversation's workspace like a chat's: never listed nor counted, tied to its line
   * by `attachSupportPicture` and gone with it. Null: the bytes are not a picture we take.
   */
  async storeSupportPicture(workspaceId: string, bytes: Buffer): Promise<string | null> {
    return this.storeHiddenPicture(workspaceId, bytes, "support_picture", CHAT_PICTURE_SIDE);
  }

  /** Ties a support picture to its line, in the line's transaction. */
  async attachSupportPicture(tx: Tx, workspaceId: string, fileId: string, supportLineId: string): Promise<void> {
    await tx.workspaceFile.updateMany({ where: { id: fileId, workspaceId, kind: "support_picture" }, data: { supportLineId } });
  }

  /** Deletes a support picture that no line took. */
  async dropSupportPicture(workspaceId: string, fileId: string): Promise<void> {
    await this.prisma.workspaceFile.deleteMany({ where: { id: fileId, workspaceId, kind: "support_picture", supportLineId: null } });
  }

  /**
   * A reference picture for a custom design request (sites/custom-designs.md), kept apart from the
   * workspace's files: never listed nor counted in storage. It waits `expiresAt` for its request to
   * take it (`attachDesignReference`), and goes with its reference after. Null: not a picture we take.
   */
  async storeDesignReference(workspaceId: string, bytes: Buffer, expiresAt: Date): Promise<string | null> {
    const fileId = await this.storeHiddenPicture(workspaceId, bytes, "design_reference", CHAT_PICTURE_SIDE);
    if (fileId) await this.prisma.workspaceFile.updateMany({ where: { id: fileId }, data: { expiresAt } });
    return fileId;
  }

  /** The reference pictures of this workspace, among these ids, that no request took yet. */
  async unsentDesignReferences(workspaceId: string, fileIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: [...fileIds] }, workspaceId, kind: "design_reference", status: "ready", designReferenceId: null }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /** Ties a reference picture to its reference, in the request's transaction: it no longer expires, and goes with it. */
  async attachDesignReference(tx: Tx, workspaceId: string, fileId: string, designReferenceId: string): Promise<void> {
    await tx.workspaceFile.updateMany({ where: { id: fileId, workspaceId, kind: "design_reference", designReferenceId: null }, data: { designReferenceId, expiresAt: null } });
  }

  /** Deletes the pictures of these references (sites/custom-designs.md, 30 days after the request ended). Never counted, so no space is given back. */
  async removeDesignReferences(tx: Tx, designReferenceIds: readonly string[]): Promise<number> {
    if (designReferenceIds.length === 0) return 0;
    const { count } = await tx.workspaceFile.deleteMany({ where: { designReferenceId: { in: [...designReferenceIds] }, kind: "design_reference" } });
    return count;
  }

  private async storeHiddenPicture(workspaceId: string, bytes: Buffer, kind: "channel_picture" | "chat_picture" | "support_picture" | "design_reference", side: number): Promise<string | null> {
    if (bytes.length > MAX_UPLOAD_BYTES || !sniffImageType(bytes)) return null;
    const picture = await shrinkImage(bytes, side).catch((error: unknown) => {
      if (error instanceof UnreadableImage) return null;
      throw error;
    });
    if (!picture) return null;
    const fileId = randomUUID();
    const thumbnailId = randomUUID();
    const keys = { file: storageKeyOf(workspaceId, fileId, picture.original.type), thumbnail: storageKeyOf(workspaceId, thumbnailId, picture.thumbnail.type) };
    const base = { workspaceId, uploadedById: null, status: "uploading" as const, createdAt: this.clock.now() };
    const row = (id: string, image: typeof picture.original, storageKey: string) => ({ ...base, id, storageKey, mimeType: image.type, sizeBytes: image.bytes.length, sha256: image.sha256, width: image.width, height: image.height });
    await this.prisma.$transaction([
      this.prisma.workspaceFile.create({ data: { ...row(fileId, picture.original, keys.file), kind } }),
      this.prisma.workspaceFile.create({ data: { ...row(thumbnailId, picture.thumbnail, keys.thumbnail), kind: "variant", parentId: fileId } }),
    ]);
    try {
      await this.storage.put(keys.file, picture.original.bytes);
      await this.storage.put(keys.thumbnail, picture.thumbnail.bytes);
    } catch (error) {
      // Never counted in storage, so there is no space to give back.
      await this.giveUp(workspaceId, [fileId, thumbnailId], 0);
      this.logger.error({ event: FilesEvent.uploadFailed, workspaceId, fileId, kind, errorCode: error instanceof ProviderError ? error.errorCode : "unknown" }, "A hidden picture was not stored");
      throw storageDown();
    }
    await this.prisma.workspaceFile.updateMany({ where: { id: { in: [fileId, thumbnailId] }, status: "uploading" }, data: { status: "ready" } });
    return fileId;
  }

  /** Deletes pictures copied from a channel, with their thumbnails, inside the caller's transaction. They were never counted, so no space is given back; the database queues their blobs. */
  async removeChannelPictures(tx: Tx, workspaceId: string, fileIds: string[]): Promise<number> {
    if (fileIds.length === 0) return 0;
    const { count } = await tx.workspaceFile.deleteMany({ where: { id: { in: fileIds }, workspaceId, kind: "channel_picture" } });
    return count;
  }

  /**
   * Saves a file the team made: it stops being temporary and counts in the account's storage from
   * now. Refused when it does not fit (`storage_full`, or `plan_required` with no plan); the file
   * then stays until its day. Saving a file that is already kept changes nothing. A working file
   * is not one to save (`not_found`).
   */
  async keep(workspaceId: string, accountId: string, fileId: string, userId: string | null): Promise<WorkspaceFileDto> {
    const saved = await this.prisma.$transaction(async (tx) => {
      // checkStorage locks the account; the workspace row is locked so its total and its files change together.
      const file = await tx.workspaceFile.findFirst({ where: { id: fileId, workspaceId, status: "ready", working: false, kind: { notIn: [...HIDDEN_KINDS] } }, select: { expiresAt: true, sizeBytes: true, variants: { where: { status: "ready" }, select: { sizeBytes: true } } } });
      if (!file) throw notFound();
      if (!file.expiresAt) return null;
      const bytes = file.sizeBytes + file.variants.reduce((sum, variant) => sum + variant.sizeBytes, 0);
      await this.entitlements.checkStorage(tx, accountId, bytes);
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      // Two saves at once: only the one that clears the date counts the space.
      const { count } = await tx.workspaceFile.updateMany({ where: { id: fileId, expiresAt: { not: null } }, data: { expiresAt: null } });
      if (count === 0) return null;
      await tx.workspaceFile.updateMany({ where: { parentId: fileId }, data: { expiresAt: null } });
      await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { increment: bytes } } });
      return bytes;
    });
    if (saved !== null) this.logger.info({ event: FilesEvent.kept, workspaceId, fileId, userId, sizeBytes: saved }, "Made file saved");
    return toDto(await this.prisma.workspaceFile.findUniqueOrThrow({ where: { id: fileId }, select: fileSelect }));
  }

  /**
   * Keeps the files a store shows: one the team made that is still temporary would be deleted
   * within days and leave an empty place on a public page. The same saving as a person's, with the
   * same refusals (`storage_full`); an id that is kept already, or is no file of the workspace,
   * is left alone. `userId`: null when the team placed it itself.
   */
  async keepAmong(workspaceId: string, fileIds: readonly string[], userId: string | null): Promise<void> {
    if (fileIds.length === 0) return;
    const temporary = await this.prisma.workspaceFile.findMany({
      where: { id: { in: [...fileIds] }, workspaceId, status: "ready", working: false, kind: { notIn: [...HIDDEN_KINDS] }, expiresAt: { not: null } },
      select: { id: true, workspace: { select: { accountId: true } } },
    });
    for (const file of temporary) await this.keep(workspaceId, file.workspace.accountId, file.id, userId);
  }

  /** Which of these ids are ready pictures of this workspace: what can be sent with a message. */
  async picturesAmong(workspaceId: string, fileIds: string[]): Promise<Set<string>> {
    if (fileIds.length === 0) return new Set();
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, status: "ready", kind: { in: [...PICTURE_KINDS] } }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /** Which of these ids are pictures the team made, not ones a person uploaded. */
  async madePicturesAmong(workspaceId: string, fileIds: string[]): Promise<Set<string>> {
    if (fileIds.length === 0) return new Set();
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, kind: "generated_design" }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /** Which of these ids are ready 3D models of this workspace: what a store's model setting may name. */
  async modelsAmong(workspaceId: string, fileIds: string[]): Promise<Set<string>> {
    if (fileIds.length === 0) return new Set();
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, status: "ready", kind: { in: [...MODEL_KINDS] } }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /** Which of these ids are ready videos of this workspace: what a post may send and a store's video setting may name. */
  async videosAmong(workspaceId: string, fileIds: string[]): Promise<Set<string>> {
    if (fileIds.length === 0) return new Set();
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, status: "ready", kind: { in: [...VIDEO_KINDS] } }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /**
   * What a store's page needs to show each of these that is a ready video of the workspace: its
   * size and length, and the size of its poster (its thumbnail) when it has one. The others are left out.
   */
  async videoFacts(workspaceId: string, fileIds: string[]): Promise<Map<string, { width: number; height: number; durationMs: number; /** It has sound: music, a voice. */ sound: boolean; poster: { width: number | null; height: number | null } | null }>> {
    if (fileIds.length === 0) return new Map();
    const rows = await this.prisma.workspaceFile.findMany({
      where: { id: { in: fileIds }, workspaceId, status: "ready", kind: { in: [...VIDEO_KINDS] } },
      select: { id: true, width: true, height: true, durationMs: true, sound: true, variants: { where: { status: "ready" }, select: { width: true, height: true }, take: 1 } },
    });
    const facts = new Map<string, { width: number; height: number; durationMs: number; sound: boolean; poster: { width: number | null; height: number | null } | null }>();
    // A video is always stored with its size and length (storeMade): one without is not one a page can place.
    for (const row of rows) if (row.width && row.height && row.durationMs) facts.set(row.id, { width: row.width, height: row.height, durationMs: row.durationMs, sound: row.sound, poster: row.variants[0] ?? null });
    return facts;
  }

  /**
   * A ready video of the workspace, whole in memory, with what it was stored with: for putting its
   * sound on again (docs/features/videos.md, Sound). A working file counts. A video the team made
   * is short (at most 200 MB, in practice a few). Null: no such video, or its blob is gone.
   */
  async videoBytes(workspaceId: string, fileId: string): Promise<{ bytes: Buffer; width: number; height: number; durationMs: number } | null> {
    const file = await this.prisma.workspaceFile.findFirst({ where: { id: fileId, workspaceId, status: "ready", kind: { in: [...VIDEO_KINDS] } }, select: { storageKey: true, mimeType: true, width: true, height: true, durationMs: true } });
    if (!file?.width || !file.height || !file.durationMs) return null;
    const blob = await this.read(file);
    return blob ? { bytes: blob.bytes, width: file.width, height: file.height, durationMs: file.durationMs } : null;
  }

  /** A ready video's poster, the picture shown before it plays (its thumbnail). Null: no such video in this workspace, or it has none. */
  async videoPoster(workspaceId: string, fileId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
    const file = await this.prisma.workspaceFile.findFirst({ where: { id: fileId, workspaceId, status: "ready", kind: { in: [...VIDEO_KINDS] } }, select: { variants: { where: { status: "ready" }, select: { storageKey: true, mimeType: true }, take: 1 } } });
    const poster = file?.variants[0];
    return poster ? this.read(poster) : null;
  }

  /** The size of each of these that is a ready picture of the workspace; the others are left out. */
  async pictureSizes(workspaceId: string, fileIds: string[]): Promise<Map<string, { width: number | null; height: number | null }>> {
    if (fileIds.length === 0) return new Map();
    const rows = await this.prisma.workspaceFile.findMany({ where: { id: { in: fileIds }, workspaceId, status: "ready", kind: { in: [...PICTURE_KINDS] } }, select: { id: true, width: true, height: true } });
    return new Map(rows.map((row) => [row.id, { width: row.width, height: row.height }]));
  }

  /** A ready picture's bytes, to send to a model with a request. Null: no such picture in this workspace. */
  pictureBytes(workspaceId: string, fileId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
    return this.bytesOf(workspaceId, fileId, PICTURE_KINDS);
  }

  /** A ready 3D model's bytes, for a store's page that shows it. Null: no such model in this workspace. */
  modelBytes(workspaceId: string, fileId: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
    return this.bytesOf(workspaceId, fileId, MODEL_KINDS);
  }

  private async bytesOf(workspaceId: string, fileId: string, kinds: readonly WorkspaceFileKind[]): Promise<{ bytes: Buffer; mimeType: string } | null> {
    const file = await this.prisma.workspaceFile.findFirst({ where: { id: fileId, workspaceId, status: "ready", kind: { in: [...kinds] } }, select: { storageKey: true, mimeType: true } });
    return file ? this.read(file) : null;
  }

  /** A small blob, whole in memory (a picture, a model): never a video. Null: the row's blob is gone. */
  private async read(file: { storageKey: string; mimeType: string }): Promise<{ bytes: Buffer; mimeType: string } | null> {
    try {
      const blob = await this.storage.get(file.storageKey);
      const parts: Buffer[] = [];
      for await (const part of blob.stream) parts.push(Buffer.from(part as Uint8Array));
      return { bytes: Buffer.concat(parts), mimeType: file.mimeType };
    } catch (error) {
      if (error instanceof ProviderError && error.errorCode === StorageErrorCode.notFound) return null;
      throw storageDown();
    }
  }

  async list(workspaceId: string, canManage: boolean, filter: { kind?: WorkspaceFileKind; pictures?: "1"; label?: PhotoLabel; productId?: string; q?: string; page?: number }): Promise<WorkspaceFilesPageDto> {
    const page = filter.page ?? 1;
    const where: Prisma.WorkspaceFileWhereInput = {
      workspaceId,
      status: "ready",
      working: false,
      kind: filter.kind ?? (filter.pictures ? { in: [...PICTURE_KINDS] } : { notIn: [...HIDDEN_KINDS] }),
      photoLabel: filter.label,
      productId: filter.productId,
      ...(filter.q ? { originalName: { contains: filter.q, mode: "insensitive" } } : {}),
    };
    const [rows, total, workspace] = await Promise.all([
      this.prisma.workspaceFile.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * FILES_PAGE_SIZE, take: FILES_PAGE_SIZE, select: fileSelect }),
      this.prisma.workspaceFile.count({ where }),
      this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { storageBytes: true } }),
    ]);
    return { items: rows.map(toDto), total, page, pageSize: FILES_PAGE_SIZE, workspaceBytes: Number(workspace.storageBytes), canManage };
  }

  /**
   * Moves a logo to another place that is empty, the file as it is: for a brand whose uploaded
   * logo sits in the main place from before the uploaded one had its own (brand-assets.md).
   * Nothing moves when the place it would go to is taken.
   */
  async moveLogo(workspaceId: string, from: LogoSlot, to: LogoSlot): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      const taken = await tx.workspaceFile.count({ where: { workspaceId, kind: "logo", logoSlot: to, status: "ready" } });
      if (taken === 0) await tx.workspaceFile.updateMany({ where: { workspaceId, kind: "logo", logoSlot: from, status: "ready" }, data: { logoSlot: to } });
    });
  }

  /** The workspace's logos, by slot. */
  async logos(workspaceId: string): Promise<Record<LogoSlot, WorkspaceFileDto | null>> {
    const rows = await this.prisma.workspaceFile.findMany({ where: { workspaceId, status: "ready", kind: "logo" }, select: fileSelect });
    const of = (slot: LogoSlot) => rows.find((row) => row.logoSlot === slot);
    const dto = (slot: LogoSlot) => {
      const row = of(slot);
      return row ? toDto(row) : null;
    };
    return { uploaded: dto("uploaded"), main: dto("main"), dark: dto("dark") };
  }

  /**
   * Changes what a listed file is called and said to show, and for a photo its label and the
   * product it is linked to. A field left out stays; null clears it. A name goes through the same
   * cleaning as an upload's, and one with nothing left after it is refused.
   */
  async update(workspaceId: string, fileId: string, change: { name?: string | null; description?: string | null; label?: PhotoLabel | null; productId?: string | null }): Promise<WorkspaceFileDto> {
    const name = change.name ? cleanFileName(change.name) : change.name;
    if (change.name && !name) throw invalid("name", "isNotEmpty");
    return this.prisma.$transaction(async (tx) => {
      const file = await tx.workspaceFile.findFirst({ where: { id: fileId, workspaceId, status: "ready", working: false, kind: { notIn: [...HIDDEN_KINDS] } }, select: { kind: true } });
      if (!file) throw notFound();
      const forPhotos = change.label !== undefined ? "label" : change.productId !== undefined ? "productId" : null;
      if (forPhotos && file.kind !== "photo") throw invalid(forPhotos, "only_for_photos");
      if (change.productId) await this.assertProduct(tx, workspaceId, change.productId);
      return toDto(await tx.workspaceFile.update({ where: { id: fileId }, data: { originalName: name, description: change.description, photoLabel: change.label, productId: change.productId }, select: fileSelect }));
    });
  }

  /**
   * The file's bytes, or those of one of its variants. A variant it does not have is `not_found`.
   * `range`: the request's `Range` header as it was sent, for a player that seeks in a video; one
   * part is given (`range` on the answer says which), a header that is not understood or asks for
   * several is ignored, and one that is not in the file throws RangeNotSatisfiable (416).
   */
  async open(workspaceId: string, fileId: string, variant?: FileVariant, range?: string): Promise<OpenedFile> {
    const file = await this.prisma.workspaceFile.findFirst({
      where: { id: fileId, workspaceId, status: "ready", kind: { not: "variant" } },
      select: { id: true, storageKey: true, mimeType: true, sizeBytes: true, originalName: true, variants: { where: { status: "ready" }, select: { storageKey: true, mimeType: true, sizeBytes: true }, take: 1 } },
    });
    if (!file) throw notFound();
    // One variant exists today (the thumbnail), so asking for a variant means that one.
    const target = variant ? file.variants[0] : file;
    if (!target) throw notFound();
    const part = parseRange(range, target.sizeBytes);
    if (part === "unsatisfiable") throw new RangeNotSatisfiable(target.sizeBytes);
    try {
      const blob = await this.storage.get(target.storageKey, part ?? undefined);
      return { stream: blob.stream, sizeBytes: blob.sizeBytes, mimeType: target.mimeType, downloadName: downloadName(file.originalName, file.id, target.mimeType), ...(part ? { range: part } : {}) };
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
      const bytes = await this.removeRow(tx, workspaceId, fileId);
      if (bytes === null) throw notFound();
      return bytes;
    });
    this.logger.info({ event: FilesEvent.deleted, workspaceId, fileId, userId, sizeBytes: freed }, "File deleted");
  }

  /** Deletes a ready file's rows and gives its space back. The workspace row must be locked. Null: no such file. */
  private async removeRow(tx: Tx, workspaceId: string, fileId: string): Promise<number | null> {
    const file = await tx.workspaceFile.findFirst({
      where: { id: fileId, workspaceId, status: "ready", kind: { notIn: [...HIDDEN_KINDS] } },
      select: { sizeBytes: true, expiresAt: true, variants: { select: { sizeBytes: true, status: true } } },
    });
    if (!file) return null;
    // A made file nobody saved was never counted. A failed variant already gave its space back.
    const bytes = file.expiresAt ? 0 : file.sizeBytes + file.variants.filter((variant) => variant.status !== "failed").reduce((sum, variant) => sum + variant.sizeBytes, 0);
    await tx.workspaceFile.delete({ where: { id: fileId } });
    await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { decrement: bytes } } });
    return bytes;
  }

  /** A photo is linked only to a product of its own workspace's brief (read here; the brief owns the table). */
  private async assertProduct(tx: Tx, workspaceId: string, productId: string): Promise<void> {
    const product = await tx.briefProduct.findFirst({ where: { id: productId, workspaceId }, select: { id: true } });
    if (!product) throw invalid("productId", "not_found");
  }

  /** An upload that storage did not take: its rows are marked failed and its space given back. */
  private async giveUp(workspaceId: string, ids: string[], bytes: number): Promise<void> {
    await this.prisma
      .$transaction(async (tx) => {
        const { count } = await tx.workspaceFile.updateMany({ where: { id: { in: ids }, status: "uploading" }, data: { status: "failed" } });
        if (count === ids.length && bytes > 0) await tx.workspace.update({ where: { id: workspaceId }, data: { storageBytes: { decrement: bytes } } });
      })
      // Left as `uploading`: the hourly sweep gives the space back.
      .catch(() => undefined);
  }
}
