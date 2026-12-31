import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { PackagesModule } from "@/modules/core/packages/packages.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Files } from "./domain/files";
import { StorageChecks } from "./domain/storage-checks";
import { FILES_CLEANUP_QUEUE, StorageCleanup } from "./domain/storage-cleanup";
import { StorageNumbers } from "./domain/storage-numbers";
import { StorageSettings } from "./domain/storage-settings";

/** Public surface for other modules (they import only this file). */
export { Files, fileTooLarge, type MadeFileInput, type OpenedFile, RangeNotSatisfiable } from "./domain/files";
export { type UploadedBytes, UploadInterceptor } from "./domain/upload.interceptor";
export { FileContentQueryDto, ListFilesDto, UpdateFileDto, UploadFileBodyDto, UploadFileDto, WorkspaceFileDto, WorkspaceFilesPageDto } from "./domain/files.dto";
export { FilesEvent } from "./domain/files.events";
export { endCard, logoOverlay, type MarkFonts, type MarkLanguage, type MarkPalette, type MarkPlace, marksPalette, type MarkValues, withMarks } from "./domain/picture-marks";
export { designAt, designOf, groundAt, logoSideOf, POST_LAYOUT_DEFAULT, type PostLayout, withHeadline } from "./domain/picture-headline";
export { acrossPost, wordsFirst, artShape, POST_DESIGN_NOTES, POST_DESIGNS, type PostDesign } from "./domain/post-design";
export { asJpeg, fitToShape, LOGO_MARK, type LogoSide, logoIcon, postSpace, type PublicCopy, sharePicture, UnreadableImage, webpAtWidths, withLogo } from "./domain/image-processing";
export { type ByteRange, LOGO_SLOTS, LOGO_VARIANTS, logoToRead, logoToShow, madeByModel, MAX_UPLOAD_BYTES, PHOTO_LABELS, VIDEO_KINDS, VIDEO_TYPE } from "./domain/file-rules";
export { StorageChecks } from "./domain/storage-checks";
export { StorageCleanup } from "./domain/storage-cleanup";
export { StorageNumbers, StorageNumbersDto, WorkspaceStoragePageDto } from "./domain/storage-numbers";
export { SetStorageSettingsDto, StorageSettings, StorageSettingsDto } from "./domain/storage-settings";
export { filesRules } from "./retention";

/** A workspace's files and where they are kept (docs/features/files-and-storage.md). */
@Module({
  imports: [BullModule.registerQueue({ name: FILES_CLEANUP_QUEUE }), EntitlementsModule, FlagsModule, PackagesModule],
  providers: [Files, StorageCleanup, StorageChecks, StorageNumbers, StorageSettings],
  exports: [Files, StorageCleanup, StorageChecks, StorageNumbers, StorageSettings],
})
export class FilesModule {}
