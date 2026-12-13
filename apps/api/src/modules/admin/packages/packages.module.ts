import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../../customer/entitlements/entitlements.module";
import { ContentModule } from "../content/content.module";
import { AddOnPrices } from "./domain/add-on-prices";
import { Packages } from "./domain/packages";
import { TrialSettings } from "./domain/trial-settings";
import { AddOnPricesController } from "./features/add-on-prices/add-on-prices.controller";
import { ManagePackagesController } from "./features/manage-packages/manage-packages.controller";
import { PricingTextController } from "./features/pricing-text/pricing-text.controller";
import { TrialSettingsController } from "./features/trial-settings/trial-settings.controller";
import { VatNotesController } from "./features/vat-notes/vat-notes.controller";

export { packagesRules } from "./retention";

/** Public surface: the public read (modules/public/packages) and, later, subscriptions. */
export { Packages, PUBLIC_PACKAGES_CACHE_KEY } from "./domain/packages";
export { PublicPackagesDto } from "./domain/package.dto";

/**
 * Packages and prices (docs/features/billing/packages-and-prices.md): the one source of prices,
 * and everything the landing's pricing section shows. Changes refresh the landing.
 */
@Module({
  imports: [ContentModule, EntitlementsModule],
  controllers: [ManagePackagesController, VatNotesController, PricingTextController, TrialSettingsController, AddOnPricesController],
  providers: [Packages, TrialSettings, AddOnPrices],
  exports: [Packages],
})
export class PackagesModule {}
