import { BullModule } from "@nestjs/bullmq";
import { PageProposals } from "./domain/page-proposals";
import { PageRunFeedback } from "./domain/page-run-feedback";
import { PagesWaiting } from "./domain/pages-waiting";
import { Module } from "@nestjs/common";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { TeamModule } from "@/modules/core/team/team.module";
import { WRITE_PAGE_QUEUE } from "./domain/page-run-rules";
import { PageRuns } from "./domain/page-runs";
import { PublicPages } from "./domain/public-pages";
import { StorePages } from "./domain/store-pages";

/** Public surface for other modules (they import only this file). */
export { PublicPages } from "./domain/public-pages";
export { PublicPageDto, PublicPagesDto } from "./domain/public-pages.dto";
export { StorePages } from "./domain/store-pages";
export { CreateStorePageDto, PublishStorePageDto, SavedPageDraftDto, SavePageDraftDto, SaveStorePageDto, StorePageDto, StorePagesDto } from "./domain/store-pages.dto";
export { PageRuns } from "./domain/page-runs";
export { PageNumbersDto, PageRunDto, PageRunStateDto, StartPageRunDto } from "./domain/page-run.dto";
export { pagesRules } from "./retention";

/**
 * A store's custom pages (docs/features/sites/custom-pages.md): what makes one safe, its draft and
 * its publishing, the Web designer's runs, and what a visitor reads. Apart from `sites` because its live blocks read the
 * catalog, which itself builds on `sites`. No controllers.
 */
@Module({
  imports: [BullModule.registerQueue({ name: WRITE_PAGE_QUEUE }), SitesModule, CommerceModule, FilesModule, FlagsModule, AiModule, BriefModule, TeamModule],
  providers: [StorePages, PublicPages, PageRuns, PageRunFeedback, PageProposals, PagesWaiting],
  exports: [StorePages, PublicPages, PageRuns],
})
export class PagesModule {}
