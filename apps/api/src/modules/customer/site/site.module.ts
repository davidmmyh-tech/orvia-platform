import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { PreviewController } from "./features/preview/preview.controller";
import { PublishController } from "./features/publish/publish.controller";
import { SiteEditorController } from "./features/site-editor/site-editor.controller";
import { SiteFillController } from "./features/site-fill/site-fill.controller";
import { StoreController } from "./features/store/store.controller";

/** Dashboard routes for a workspace's store (docs/features/sites/store.md). */
@Module({
  imports: [SitesModule, AccountsModule, CustomerAuthModule],
  controllers: [StoreController, PreviewController, PublishController, SiteEditorController, SiteFillController],
})
export class CustomerSiteModule {}
