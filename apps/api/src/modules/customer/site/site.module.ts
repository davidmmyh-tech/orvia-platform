import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { PagesModule } from "@/modules/core/pages/pages.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { OwnDomainController } from "./features/own-domain/own-domain.controller";
import { PreviewController } from "./features/preview/preview.controller";
import { PublishController } from "./features/publish/publish.controller";
import { SiteEditorController } from "./features/site-editor/site-editor.controller";
import { SiteFillController } from "./features/site-fill/site-fill.controller";
import { SiteTemplatesController } from "./features/site-templates/site-templates.controller";
import { StoreController } from "./features/store/store.controller";
import { StorePagesController } from "./features/store-pages/store-pages.controller";

/** Dashboard routes for a workspace's store (docs/features/sites/store.md). */
@Module({
  imports: [SitesModule, PagesModule, AccountsModule, CustomerAuthModule],
  controllers: [StoreController, PreviewController, PublishController, SiteEditorController, SiteFillController, SiteTemplatesController, StorePagesController, OwnDomainController],
})
export class CustomerSiteModule {}
