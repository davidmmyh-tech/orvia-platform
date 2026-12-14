import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FILES_CLEANUP_QUEUE, StorageCleanup } from "./domain/storage-cleanup";
import { FilesCleanupProcessor } from "./jobs/files-cleanup.processor";

/** Public surface, for tests. */
export { FILES_CLEANUP_QUEUE, StorageCleanup } from "./domain/storage-cleanup";

/** Files' scheduled jobs: removing deleted files' blobs, and tidying unfinished uploads. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: FILES_CLEANUP_QUEUE })],
  providers: [StorageCleanup, FilesCleanupProcessor],
})
export class FilesJobsModule {}
