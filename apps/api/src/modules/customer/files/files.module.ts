import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { FilesController } from "./features/files/files.controller";

/** Dashboard routes for a workspace's files. */
@Module({
  imports: [FilesModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [FilesController],
})
export class CustomerFilesModule {}
