import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Files } from "./domain/files";
import { StorageCleanup } from "./domain/storage-cleanup";

/** Public surface for other modules (they import only this file). */
export { Files, fileTooLarge, type OpenedFile } from "./domain/files";
export { FileContentQueryDto, ListFilesDto, UploadFileBodyDto, UploadFileDto, WorkspaceFileDto, WorkspaceFilesPageDto } from "./domain/files.dto";
export { FilesEvent } from "./domain/files.events";
export { MAX_UPLOAD_BYTES } from "./domain/file-rules";
export { StorageCleanup } from "./domain/storage-cleanup";
export { filesRules } from "./retention";

/** A workspace's files and where they are kept (docs/features/files-and-storage.md). */
@Module({
  imports: [EntitlementsModule, FlagsModule],
  providers: [Files, StorageCleanup],
  exports: [Files, StorageCleanup],
})
export class FilesModule {}
