import { Module } from "@nestjs/common";
import { FilesModule } from "@/modules/core/files/files.module";
import { StorageController } from "./features/storage/storage.controller";

/** Staff's view of file storage (docs/features/files-and-storage.md, Admin). The kill switch is the `brand_assets` flag. */
@Module({
  imports: [FilesModule],
  controllers: [StorageController],
})
export class AdminFilesModule {}
