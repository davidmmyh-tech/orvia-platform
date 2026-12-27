import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { EXPORT_QUEUE } from "./domain/account-exports";
import { ExportBuilder } from "./domain/export-builder";
import { BuildExportProcessor } from "./jobs/build-export.processor";

/** The exports module's job processor. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: EXPORT_QUEUE }), CustomerAuthModule, BriefModule, BrandModule, CommerceModule, NotificationsModule],
  providers: [ExportBuilder, BuildExportProcessor],
})
export class ExportsJobsModule {}
