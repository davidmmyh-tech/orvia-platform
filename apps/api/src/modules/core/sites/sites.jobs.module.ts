import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FILL_SITE_QUEUE } from "./domain/site-fill-rules";
import { SYNC_PICTURES_QUEUE } from "./domain/public-picture-rules";
import { FillSiteProcessor } from "./jobs/fill-site.processor";
import { SyncPicturesProcessor } from "./jobs/sync-pictures.processor";
import { SitesModule } from "./sites.module";

/** The stores' job processors: the fill action's runs, and the public copies of stores' pictures. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: FILL_SITE_QUEUE }, { name: SYNC_PICTURES_QUEUE }), SitesModule],
  providers: [FillSiteProcessor, SyncPicturesProcessor],
})
export class SitesJobsModule {}
