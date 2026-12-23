import { Module } from "@nestjs/common";
import { StorefrontAccessModule } from "./access/access.module";
import { StorefrontAccountModule } from "./account/account.module";
import { StorefrontCatalogModule } from "./catalog/catalog.module";
import { StorefrontCheckoutModule } from "./checkout/checkout.module";
import { StorefrontPagesModule } from "./pages/pages.module";
import { StorefrontInboxModule } from "./inbox/inbox.module";
import { StorefrontStoreModule } from "./store/store.module";

/**
 * What a store's visitor reaches, under /v1/storefront. Not public: only the sites app calls
 * these, with the internal key, on the internal network (docs/architecture.md).
 */
@Module({
  imports: [StorefrontAccessModule, StorefrontStoreModule, StorefrontCatalogModule, StorefrontCheckoutModule, StorefrontAccountModule, StorefrontPagesModule, StorefrontInboxModule],
})
export class StorefrontModule {}
