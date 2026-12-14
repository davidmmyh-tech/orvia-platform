import { Module } from "@nestjs/common";
import { ContentModule } from "@/modules/core/content/content.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { PackagesModule } from "@/modules/core/packages/packages.module";
import { AddOnPricesController } from "./features/add-on-prices/add-on-prices.controller";
import { ManagePackagesController } from "./features/manage-packages/manage-packages.controller";
import { PricingTextController } from "./features/pricing-text/pricing-text.controller";
import { TrialSettingsController } from "./features/trial-settings/trial-settings.controller";
import { VatNotesController } from "./features/vat-notes/vat-notes.controller";

/** Staff routes for packages, prices and trial settings. */
@Module({
  imports: [PackagesModule, ContentModule, EntitlementsModule],
  controllers: [ManagePackagesController, VatNotesController, PricingTextController, TrialSettingsController, AddOnPricesController],
})
export class AdminPackagesModule {}
