import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { BrandController } from "./features/brand/brand.controller";
import { LogoColors } from "./shared/logo-colors.service";
import { LogoFonts } from "./features/logo-identity/logo-fonts.service";
import { LogoIdentityController } from "./features/logo-identity/logo-identity.controller";
import { LogoIdentity } from "./features/logo-identity/logo-identity.service";
import { LogoRedrawController } from "./features/logo-redraw/logo-redraw.controller";
import { FontSuggestionAvailability } from "./shared/font-suggestion-availability";
import { RedrawAvailability } from "./shared/redraw-availability";
import { LogoRedraws } from "./features/logo-redraw/logo-redraw.service";

/** Dashboard routes for a workspace's brand: its colours and fonts, with its logos, and the Designer's redraw of the main logo. */
@Module({
  imports: [BrandModule, FilesModule, AccountsModule, CustomerAuthModule, EntitlementsModule, AiModule],
  controllers: [BrandController, LogoRedrawController, LogoIdentityController],
  providers: [LogoColors, LogoRedraws, RedrawAvailability, LogoFonts, LogoIdentity, FontSuggestionAvailability],
})
export class CustomerBrandModule {}
