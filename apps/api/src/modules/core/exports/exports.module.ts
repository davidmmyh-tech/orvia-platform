import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { CommerceModule } from "@/modules/core/commerce/commerce.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AccountExports, EXPORT_QUEUE } from "./domain/account-exports";
import { ExportBuilder } from "./domain/export-builder";

/** Public surface for other modules (they import only this file). */
export { AccountExports, EXPORT_KEEP_MS, EXPORT_QUEUE, exportKeyOf, type OpenedExport } from "./domain/account-exports";
export { EXPORT_VERSION, ExportBuilder } from "./domain/export-builder";
export { AccountExportDto, LatestExportDto } from "./domain/exports.dto";
export { ExportsEvent } from "./domain/exports.events";
export { exportsRules } from "./retention";

/**
 * An account's export, built by the worker (docs/features/customer-accounts/deleting-accounts-and-users.md, Export).
 * The builder is provided here too, so a test can build an export without a worker.
 */
@Module({
  imports: [BullModule.registerQueue({ name: EXPORT_QUEUE }), CustomerAuthModule, BriefModule, BrandModule, CommerceModule, NotificationsModule],
  providers: [AccountExports, ExportBuilder],
  exports: [AccountExports, ExportBuilder],
})
export class ExportsModule {}
