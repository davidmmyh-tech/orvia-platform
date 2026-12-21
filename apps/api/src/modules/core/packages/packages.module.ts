/**
 * Packages, their prices, add-on prices and the trial settings
 * (docs/features/billing/packages-and-prices.md), read by the public list, by billing and by
 * entitlements.
 */
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { ContentModule } from "@/modules/core/content/content.module";
import { AddOnPrices } from "./domain/add-on-prices";
import { Packages } from "./domain/packages";
import { TrialSettings } from "./domain/trial-settings";

export { packagesRules } from "./retention";

/** Public surface: the public read (modules/public/packages) and, later, subscriptions. */
export { Packages, PUBLIC_PACKAGES_CACHE_KEY } from "./domain/packages";
export { KEY_PATTERN as PACKAGE_KEY_PATTERN } from "./domain/package-rules";
export { PublicPackagesDto } from "./domain/package.dto";

/**
 * Packages and prices (docs/features/billing/packages-and-prices.md): the one source of prices,
 * and everything the landing's pricing section shows. Changes refresh the landing.
 */
// For this module's features in the caller groups.
export { AddOnPrices } from "./domain/add-on-prices";
export { AddOnPricesStateDto, SetAddOnPricesDto } from "./domain/add-on-prices.dto";
export { ArchivePackageDto, CreatePackageDto, PackageDto, PricingTextDto, ReorderPackagesDto, SetCardDto, SetPricesDto, SetPricingTextDto, UpdatePackageDto, VatNoteDto } from "./domain/package.dto";
export { SetTrialSettingDto, TrialSettingStateDto } from "./domain/trial-setting.dto";
export { TrialSettings } from "./domain/trial-settings";

@Module({
  imports: [ContentModule, EntitlementsModule],
  providers: [Packages, TrialSettings, AddOnPrices],
  exports: [Packages, TrialSettings, AddOnPrices],
})
export class PackagesModule {}
