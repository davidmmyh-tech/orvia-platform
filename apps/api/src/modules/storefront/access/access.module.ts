import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { StorefrontGuard } from "./domain/storefront.guard";

/** Public surface for the storefront's other modules (they import only this file). */
export { CartKeyOf, ChatTokenOf, CurrentShopper, CurrentStore, TouchOf, WithoutStore } from "./domain/decorators";

/** Who may call /v1/storefront/*: the sites app with the internal key (docs/features/sites/request-path.md). */
@Module({
  imports: [SitesModule],
  providers: [{ provide: APP_GUARD, useClass: StorefrontGuard }],
})
export class StorefrontAccessModule {}
