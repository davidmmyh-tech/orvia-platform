import { Module } from "@nestjs/common";
import { ContentModule } from "../content/content.module";
import { Packages } from "./domain/packages";
import { ManagePackagesController } from "./features/manage-packages/manage-packages.controller";
import { PricingTextController } from "./features/pricing-text/pricing-text.controller";
import { VatNotesController } from "./features/vat-notes/vat-notes.controller";

/** Public surface: the public read (modules/public/packages) and, later, subscriptions. */
export { Packages, PUBLIC_PACKAGES_CACHE_KEY } from "./domain/packages";
export { PublicPackagesDto } from "./domain/package.dto";

/**
 * Packages and prices (docs/features/billing/packages-and-prices.md): the one source of prices,
 * and everything the landing's pricing section shows. Changes refresh the landing.
 */
@Module({
  imports: [ContentModule],
  controllers: [ManagePackagesController, VatNotesController, PricingTextController],
  providers: [Packages],
  exports: [Packages],
})
export class PackagesModule {}
