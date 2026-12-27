import { BullModule } from "@nestjs/bullmq";
import { SiteProposals } from "./domain/site-proposals";
import { StoreSiteReaders } from "./domain/store-site-readers";
import { SiteLook } from "./domain/site-look";
import { SiteOnFacts } from "./domain/site-on-facts";
import { StoreContactChanges } from "./domain/store-contact-changes";
import { StoreOrderNumbers } from "./domain/store-order-numbers";
import { SiteFillFeedback } from "./domain/site-fill-feedback";
import { SiteFillWaiting } from "./domain/site-fill-waiting";
import { Module } from "@nestjs/common";
import { TeamModule } from "@/modules/core/team/team.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { StoreModeration } from "./domain/store-moderation";
import { StoreReports } from "./domain/store-reports";
import { SitesCache } from "./domain/sites-cache";
import { StoreBriefLink } from "./domain/store-brief-link";
import { Stores } from "./domain/stores";
import { StoreSites } from "./domain/store-sites";
import { SiteTemplates } from "./domain/site-templates";
import { TemplateGrants } from "./domain/template-grants";
import { FILL_SITE_QUEUE } from "./domain/site-fill-rules";
import { SYNC_PICTURES_QUEUE } from "./domain/public-picture-rules";
import { StorePictureRequests } from "./domain/store-picture-requests";
import { StoreChanges } from "./domain/store-changes";
import { OutboxModule } from "@/modules/core/outbox/outbox.module";
import { StorePictureSources } from "./domain/store-picture-sources";
import { StorePictures } from "./domain/store-pictures";
import { SiteFills } from "./domain/site-fills";
import { DrawnPictures } from "./domain/drawn-pictures";
import { SiteFilmPlacing } from "./domain/site-film-placing";
import { SiteVideos } from "./domain/site-videos";
import { StoreProductPhotos } from "./domain/store-product-photos";
import { OwnDomains } from "./domain/own-domains";
import { StoreAddresses } from "./domain/store-addresses";

/** Public surface for other modules (they import only this file). */
export { type StoreRef, Stores } from "./domain/stores";
export { type ProductPhotosReader, StoreProductPhotos } from "./domain/store-product-photos";
export { StoreOrderNumbers } from "./domain/store-order-numbers";
export { StoreAddresses } from "./domain/store-addresses";
export { OwnDomains } from "./domain/own-domains";
export { ConnectDomainDto, DomainNumbersDto, OwnDomainDto, StaffConnectDomainDto, StaffRemoveDomainDto } from "./domain/own-domain.dto";
export { inStore, type StoreScope } from "./domain/store-scope";
export { isSlug, RESERVED_SLUGS, SLUG_CHOICE_MAX, SLUG_CHOICE_MIN, SLUG_HOLD_DAYS, SLUG_MAX_LENGTH } from "./domain/slug-rules";
export { PUBLISH_REFUSALS, type PublishRefusal, STORE_STATES, type StoreState } from "./domain/store-state-rules";
export { AccountWebsitesDto, GiveWebsiteDto, PreviewLinkDto, SaveStoreDto, SlugCheckDto, StoreDto, StoreLookupDto, StoreRefDto } from "./domain/sites.dto";
export { StoreSites } from "./domain/store-sites";
export { SiteTemplates } from "./domain/site-templates";
export { TemplateGrants, type TemplateGrantView } from "./domain/template-grants";
export { choosableTemplates, TEMPLATE_KEYS } from "./domain/site-rules";
export { ChooseTemplateDto, SiteTemplatesDto } from "./domain/site-templates.dto";
export { templateOf } from "./domain/site-rules";
export { StoreFactsDto, StorePictureDto, StoreSiteDto, StoreVideoDto } from "./domain/site.dto";
export { type PictureSource, StorePictureSources } from "./domain/store-picture-sources";
export { StorePictureRequests } from "./domain/store-picture-requests";
export { StoreChanges } from "./domain/store-changes";
export { SitesCache } from "./domain/sites-cache";
export { SaveStoreSiteDto, StoreSiteEditorDto } from "./domain/site-editor.dto";
export { SiteFills } from "./domain/site-fills";
export { type Drawn, DrawnPictures } from "./domain/drawn-pictures";
export { PICTURE_ERRORS, type PictureError, pictureErrorOf } from "./domain/drawn-picture-rules";
export { StorePictures } from "./domain/store-pictures";
export { PUBLIC_PREFIX, PUBLIC_WIDTHS, SYNC_PICTURES_QUEUE } from "./domain/public-picture-rules";
export { SiteFillAgainDto, SiteFillCostDto, SiteFillCostQuery, SiteFillDto, SiteFillStateDto, StartSiteFillDto } from "./domain/site-fill.dto";
export { FILL_NOTE_MAX, SITE_FILL_ACTION } from "./domain/site-fill-rules";
export { StoreModeration } from "./domain/store-moderation";
export { StoreReports } from "./domain/store-reports";
export {
  AdminStoreDto,
  AdminStoresPageDto,
  CreateStoreReportDto,
  ListStoreReportsQuery,
  ListStoresQuery,
  REPORT_NOTE_MAX,
  STORE_REPORT_REASONS,
  StoreNumbersDto,
  StoreReportDto,
  StoreReportsPageDto,
  SuspendStoreDto,
  TakeBackAddressDto,
} from "./domain/moderation.dto";
export { decodeCursor, encodeCursor } from "./domain/list-cursor";
export { sitesRules } from "./retention";

/**
 * Stores (docs/features/sites/README.md): each workspace's store, its address and its state, and
 * the scope every storefront request works inside. No controllers: the dashboard's routes are in
 * `modules/customer/site`, staff's in `modules/admin/sites`, a visitor's in `modules/storefront`.
 */
@Module({
  imports: [BullModule.registerQueue({ name: FILL_SITE_QUEUE }, { name: SYNC_PICTURES_QUEUE }), EntitlementsModule, FlagsModule, NotificationsModule, BriefModule, BrandModule, FilesModule, AiModule, OutboxModule, TeamModule],
  providers: [SiteLook, SiteOnFacts, StoreOrderNumbers, StoreContactChanges, Stores, StoreAddresses, OwnDomains, StoreChanges, SitesCache, StoreBriefLink, StorePictureRequests, StorePictureSources, StorePictures, StoreModeration, StoreReports, StoreSites, SiteTemplates, TemplateGrants, DrawnPictures, StoreProductPhotos, SiteVideos, SiteFilmPlacing, SiteFills, SiteFillFeedback, SiteFillWaiting, StoreSiteReaders, SiteProposals],
  exports: [Stores, StoreOrderNumbers, StoreProductPhotos, StoreAddresses, OwnDomains, StoreChanges, StoreModeration, StoreReports, StoreSites, SiteTemplates, TemplateGrants, DrawnPictures, SiteFills, StorePictures, StorePictureSources, StorePictureRequests, SitesCache],
})
export class SitesModule {}
