import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { BrandController } from "./features/brand/brand.controller";
import { LogoColors } from "./features/brand/logo-colors.service";

/** Dashboard routes for a workspace's brand: its colours and fonts, with its logos. */
@Module({
  imports: [BrandModule, FilesModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [BrandController],
  providers: [LogoColors],
})
export class CustomerBrandModule {}
