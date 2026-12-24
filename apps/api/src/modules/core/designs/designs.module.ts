import { Module } from "@nestjs/common";
import { BillingModule } from "@/modules/core/billing/billing.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { DesignPayments } from "./domain/design-payments";
import { DesignRequests } from "./domain/design-requests";
import { DesignReviews } from "./domain/design-reviews";
import { DesignUpkeep } from "./domain/design-upkeep";
import { FreeDesigns } from "./domain/free-designs";

/** Public surface for other modules (they import only this file). */
export { DesignPayments } from "./domain/design-payments";
export { DesignRequests } from "./domain/design-requests";
export { DesignReviews } from "./domain/design-reviews";
export { DesignUpkeep } from "./domain/design-upkeep";
export { FreeDesigns } from "./domain/free-designs";
export * from "./domain/designs.dto";
export { designsRules } from "./retention";

/**
 * Custom designs (docs/features/sites/custom-designs.md): a store asks Orvistra's team for a design
 * of its own, made as a private template only its account may choose. Paid through billing, or with
 * a free design from a gift or a package.
 */
@Module({
  imports: [BillingModule, FilesModule, FlagsModule, SitesModule],
  providers: [DesignRequests, DesignReviews, DesignPayments, DesignUpkeep, FreeDesigns],
  exports: [DesignRequests, DesignReviews, DesignPayments, DesignUpkeep, FreeDesigns],
})
export class DesignsModule {}
